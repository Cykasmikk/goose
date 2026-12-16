use crate::config::paths::Paths;
use futures::future::{BoxFuture, FutureExt, Shared};
use oi_kit_providers::canonical::{fetch_remote_catalog, load_cached_catalog};
use std::path::PathBuf;
use std::sync::OnceLock;

const CATALOG_URL: &str = "https://models.dev/api.json";
const CATALOG_URL_ENV: &str = "GOOSE_MODEL_CATALOG_URL";
const OFFLINE_ENV: &str = "GOOSE_OFFLINE";

static DOWNLOAD: OnceLock<Shared<BoxFuture<'static, ()>>> = OnceLock::new();

fn cache_dir() -> PathBuf {
    Paths::in_data_dir("model_catalog")
}

fn is_truthy(value: &str) -> bool {
    matches!(value.trim().to_lowercase().as_str(), "1" | "true" | "yes")
}

/// Air-gapped deployments set GOOSE_OFFLINE and may point GOOSE_MODEL_CATALOG_URL
/// at an internal mirror; "off" or an empty value disables the download outright.
fn catalog_url(catalog_url: Option<String>, offline: Option<String>) -> Option<String> {
    match catalog_url.map(|url| url.trim().to_string()) {
        Some(url) if url.is_empty() || url.eq_ignore_ascii_case("off") => None,
        Some(url) => Some(url),
        None if offline.as_deref().is_some_and(is_truthy) => None,
        None => Some(CATALOG_URL.to_string()),
    }
}

pub fn initialize() {
    let cache_dir = cache_dir();
    if let Err(error) = load_cached_catalog(&cache_dir) {
        tracing::warn!(%error, "ignoring invalid cached model catalog");
    }

    let Some(url) = catalog_url(
        std::env::var(CATALOG_URL_ENV).ok(),
        std::env::var(OFFLINE_ENV).ok(),
    ) else {
        return;
    };

    let download = tokio::spawn(async move {
        if let Err(error) = refresh(&url, cache_dir).await {
            tracing::warn!(%error, "failed to refresh remote model catalog");
        }
    });
    let _ = DOWNLOAD.set(download.map(|_| ()).boxed().shared());
}

pub async fn wait_for_download() {
    if let Some(download) = DOWNLOAD.get() {
        download.clone().await;
    }
}

async fn refresh(url: &str, cache_dir: PathBuf) -> anyhow::Result<()> {
    let Some(catalog) = fetch_remote_catalog(url, &cache_dir).await? else {
        return Ok(());
    };
    // Parsing the catalog is slow enough to stall the runtime's timers. Only
    // this step goes to the blocking pool, so shutting the runtime down still
    // cancels the download instead of waiting for it.
    tokio::task::spawn_blocking(move || catalog.install(&cache_dir)).await?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn catalog_url_defaults_to_models_dev() {
        assert_eq!(catalog_url(None, None).as_deref(), Some(CATALOG_URL));
    }

    #[test]
    fn offline_disables_the_default_catalog() {
        assert_eq!(catalog_url(None, Some("1".into())), None);
        assert_eq!(catalog_url(None, Some("TRUE".into())), None);
        assert_eq!(
            catalog_url(None, Some("0".into())).as_deref(),
            Some(CATALOG_URL)
        );
    }

    #[test]
    fn explicit_url_wins_and_off_disables() {
        assert_eq!(
            catalog_url(
                Some("https://mirror.internal/api.json".into()),
                Some("1".into())
            )
            .as_deref(),
            Some("https://mirror.internal/api.json")
        );
        assert_eq!(catalog_url(Some("off".into()), None), None);
        assert_eq!(catalog_url(Some("  ".into()), None), None);
    }
}
