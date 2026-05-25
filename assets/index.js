const CLIENT_ID = "cb0076c137f11a4";
const API_BASE = "https://api.imgur.com/3/gallery";

const state = {
    section: "hot",
    sort: "viral",
    window: "day",
    mediaType: "all",
    page: 0,
    hasMore: true,
    isLoading: false,
    abortController: null
};

const nodes = {
    filters: document.getElementById("filters"),
    gallery: document.getElementById("gallery"),
    loadMoreBtn: document.getElementById("loadMoreBtn"),
    refreshBtn: document.getElementById("refreshBtn"),
    statusText: document.getElementById("statusText"),
    errorBanner: document.getElementById("errorBanner"),
    previewModal: document.getElementById("previewModal"),
    previewContent: document.getElementById("previewContent"),
    closePreview: document.getElementById("closePreview"),
    cardTemplate: document.getElementById("galleryCardTemplate")
};

const MEDIA_TYPES = {
    image: ["image/jpeg", "image/jpg", "image/png", "image/webp"],
    gif: ["image/gif"],
    video: ["video/mp4"]
};

function setStatus(message) {
    nodes.statusText.textContent = message;
}

function showError(message) {
    nodes.errorBanner.textContent = message;
    nodes.errorBanner.hidden = false;
    window.clearTimeout(showError.timeoutId);
    showError.timeoutId = window.setTimeout(() => {
        nodes.errorBanner.hidden = true;
    }, 3500);
}

function getMediaKind(type = "") {
    if (MEDIA_TYPES.image.includes(type)) return "image";
    if (MEDIA_TYPES.gif.includes(type)) return "gif";
    if (MEDIA_TYPES.video.includes(type)) return "video";
    return "other";
}

function mediaMatchesFilter(type) {
    if (state.mediaType === "all") {
        return getMediaKind(type) !== "other";
    }
    return getMediaKind(type) === state.mediaType;
}

function flattenGalleryItems(items = []) {
    return items.flatMap((entry) => {
        const source = Array.isArray(entry.images) && entry.images.length > 0 ? entry.images : [entry];

        return source
            .filter((asset) => asset?.link && asset?.type && mediaMatchesFilter(asset.type))
            .map((asset) => ({
                id: asset.id || entry.id,
                title: asset.title || entry.title || "Untitled",
                type: asset.type,
                link: asset.link,
                mp4: asset.mp4 || null,
                width: asset.width || null,
                height: asset.height || null,
                points: entry.points || 0,
                views: entry.views || 0
            }));
    });
}

function createMediaNode(item, preview = false) {
    const kind = getMediaKind(item.type);
    const videoSource = item.mp4 || item.link;

    if (kind === "video" || kind === "gif") {
        const video = document.createElement("video");
        video.src = videoSource;
        video.loop = kind === "gif";
        video.muted = kind === "gif";
        video.autoplay = kind === "gif";
        video.playsInline = true;
        video.controls = preview || kind === "video";
        video.preload = "metadata";
        return video;
    }

    const img = document.createElement("img");
    img.src = item.link;
    img.loading = "lazy";
    img.alt = item.title;
    return img;
}

function renderItems(items, { append = true } = {}) {
    if (!append) {
        nodes.gallery.textContent = "";
    }

    if (items.length === 0 && !append) {
        const empty = document.createElement("p");
        empty.className = "card-subtitle";
        empty.textContent = "No media found for this filter combination.";
        nodes.gallery.appendChild(empty);
        return;
    }

    const fragment = document.createDocumentFragment();
    items.forEach((item) => {
        const card = nodes.cardTemplate.content.firstElementChild.cloneNode(true);
        const mediaButton = card.querySelector(".card-media");

        mediaButton.appendChild(createMediaNode(item));
        mediaButton.addEventListener("click", () => openPreview(item));

        card.querySelector(".card-title").textContent = item.title;
        card.querySelector(".card-subtitle").textContent = `${getMediaKind(item.type).toUpperCase()} | ${item.points} pts | ${item.views} views`;
        fragment.appendChild(card);
    });

    nodes.gallery.appendChild(fragment);
}

function openPreview(item) {
    nodes.previewContent.textContent = "";
    nodes.previewContent.appendChild(createMediaNode(item, true));
    if (!nodes.previewModal.open) {
        nodes.previewModal.showModal();
    }
}

function closePreview() {
    if (nodes.previewModal.open) {
        nodes.previewModal.close();
    }
}

function buildUrl() {
    const params = new URLSearchParams({
        showViral: "true",
        mature: "false",
        album_previews: "true"
    });

    return `${API_BASE}/${state.section}/${state.sort}/${state.window}/${state.page}?${params.toString()}`;
}

async function fetchGallery({ reset = false } = {}) {
    if (state.isLoading) {
        return;
    }

    state.isLoading = true;
    nodes.loadMoreBtn.disabled = true;
    nodes.refreshBtn.disabled = true;

    if (reset) {
        state.page = 0;
        state.hasMore = true;
    }

    if (state.abortController) {
        state.abortController.abort();
    }

    state.abortController = new AbortController();
    setStatus("Loading media from Imgur...");

    try {
        const response = await fetch(buildUrl(), {
            headers: {
                Authorization: `Client-ID ${CLIENT_ID}`
            },
            signal: state.abortController.signal
        });

        if (!response.ok) {
            throw new Error(`Request failed (${response.status})`);
        }

        const payload = await response.json();
        const items = flattenGalleryItems(payload.data || []);

        if (reset) {
            renderItems(items, { append: false });
        } else {
            renderItems(items, { append: true });
        }

        state.hasMore = items.length > 0;
        if (state.hasMore) {
            state.page += 1;
        }

        const message = items.length === 0
            ? "No more items found for this filter."
            : `Loaded ${items.length} items from page ${state.page}.`;
        setStatus(message);
    } catch (error) {
        if (error.name !== "AbortError") {
            showError("Could not load gallery. Please try again.");
            setStatus("Last request failed.");
            console.error(error);
        }
    } finally {
        state.isLoading = false;
        nodes.loadMoreBtn.disabled = !state.hasMore;
        nodes.refreshBtn.disabled = false;
    }
}

function onFiltersSubmit(event) {
    event.preventDefault();
    const formData = new FormData(nodes.filters);

    state.section = formData.get("section");
    state.sort = formData.get("sort");
    state.window = formData.get("window");
    state.mediaType = formData.get("mediaType");

    fetchGallery({ reset: true });
}

function initialize() {
    nodes.filters.addEventListener("submit", onFiltersSubmit);
    nodes.loadMoreBtn.addEventListener("click", () => fetchGallery());
    nodes.refreshBtn.addEventListener("click", () => fetchGallery({ reset: true }));
    nodes.closePreview.addEventListener("click", closePreview);
    nodes.previewModal.addEventListener("click", (event) => {
        const rect = nodes.previewModal.getBoundingClientRect();
        const clickedOutside = event.clientX < rect.left
            || event.clientX > rect.right
            || event.clientY < rect.top
            || event.clientY > rect.bottom;
        if (clickedOutside) {
            closePreview();
        }
    });

    fetchGallery({ reset: true });
}

initialize();