/**
 * XeroTools Live Backend Service
 * Connected to live FastAPI backend at https://api.xero-backnode1.de5.net
 */

export const FASTAPI_BASE_URL = "https://api.xero-backnode1.de5.net";

export interface DownloadResponse {
  blob: Blob;
  fileName: string;
  contentType: string;
  fileSize: number;
}

export interface ImageProcessResponse {
  blob: Blob;
  url: string;
  fileName: string;
  fileSize: number;
}

/**
 * Helper to trigger automatic file download in the browser
 */
export function triggerBrowserDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.style.display = "none";
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 1000);
}

/**
 * Extracts filename from Content-Disposition header if available
 */
function extractFilename(dispositionHeader: string | null, fallback: string): string {
  if (!dispositionHeader) return fallback;
  
  // Try filename*=utf-8''... (RFC 5987)
  const utf8Match = dispositionHeader.match(/filename\*=utf-8''([^;]+)/i);
  if (utf8Match && utf8Match[1]) {
    try {
      return decodeURIComponent(utf8Match[1]);
    } catch {
      return utf8Match[1];
    }
  }

  // Try filename="xyz" or filename=xyz
  const match = dispositionHeader.match(/filename=["']?([^"';]+)["']?/i);
  if (match && match[1]) {
    return match[1].trim();
  }

  return fallback;
}

/**
 * ENDPOINT 1: Multi Downloader
 * POST https://api.xero-backnode1.de5.net/download
 * Accepts FormData with:
 *   - url (string, required)
 *   - type (string, optional): "video" or "audio" (default: "video")
 * Returns: file download (MP4 for video, MP3 for audio)
 */
export async function downloadMedia(
  url: string,
  type: "video" | "audio" = "video",
  onProgress?: (message: string) => void
): Promise<DownloadResponse> {
  const cleanUrl = url.trim();
  if (!cleanUrl) {
    throw new Error("Please enter a valid media link.");
  }

  onProgress?.("Connecting to FastAPI backend...");

  const formData = new FormData();
  formData.append("url", cleanUrl);
  formData.append("type", type);

  let response: Response | null = null;
  let lastError = "";

  // 1. First attempt: Direct call to live FastAPI backend
  try {
    onProgress?.(`Contacting live download node: ${FASTAPI_BASE_URL}...`);
    const directRes = await fetch(`${FASTAPI_BASE_URL}/download`, {
      method: "POST",
      body: formData,
    });

    if (directRes.ok) {
      response = directRes;
    } else {
      const errText = await directRes.text().catch(() => "");
      lastError = errText || `Server responded with HTTP ${directRes.status}`;
    }
  } catch (err: any) {
    // Likely CORS or network error when calling cross-origin directly
    lastError = err.message || "Direct connection failed";
  }

  // 2. Fallback attempt: Server proxy route to bypass browser CORS / mixed-content restrictions
  if (!response) {
    try {
      onProgress?.("Routing through server proxy tunnel...");
      const proxyRes = await fetch("/api/download", {
        method: "POST",
        body: formData,
      });

      if (proxyRes.ok) {
        response = proxyRes;
      } else {
        const errJson = await proxyRes.json().catch(() => ({}));
        lastError = errJson.detail || errJson.error || lastError || `HTTP ${proxyRes.status}`;
      }
    } catch (err: any) {
      lastError = err.message || lastError;
    }
  }

  if (!response || !response.ok) {
    throw new Error(lastError || "Download failed. Please check the link and try again.");
  }

  onProgress?.("Streaming media bytes to browser...");
  const blob = await response.blob();
  const contentType = response.headers.get("content-type") || (type === "audio" ? "audio/mpeg" : "video/mp4");
  const fallbackName = `xero-${Date.now()}.${type === "audio" ? "mp3" : "mp4"}`;
  const fileName = extractFilename(response.headers.get("content-disposition"), fallbackName);

  return {
    blob,
    fileName,
    contentType,
    fileSize: blob.size,
  };
}

/**
 * ENDPOINT 2: Background Remover
 * POST https://api.xero-backnode1.de5.net/remove-bg
 * Accepts FormData with:
 *   - file (File, required)
 * Returns: PNG image with background removed
 */
export async function removeBackground(
  file: File,
  onProgress?: (message: string) => void
): Promise<ImageProcessResponse> {
  if (!file) {
    throw new Error("Please select an image file to process.");
  }

  onProgress?.("Uploading image to FastAPI server...");

  const formData = new FormData();
  formData.append("file", file);

  let response: Response | null = null;
  let lastError = "";

  // 1. Direct call to live FastAPI backend
  try {
    onProgress?.("AI model segmenting background...");
    const directRes = await fetch(`${FASTAPI_BASE_URL}/remove-bg`, {
      method: "POST",
      body: formData,
    });

    if (directRes.ok) {
      response = directRes;
    } else {
      const errText = await directRes.text().catch(() => "");
      lastError = errText || `Server responded with HTTP ${directRes.status}`;
    }
  } catch (err: any) {
    lastError = err.message || "Direct connection failed";
  }

  // 2. Fallback via proxy route
  if (!response) {
    try {
      onProgress?.("Routing through server proxy tunnel...");
      const proxyRes = await fetch("/api/remove-bg", {
        method: "POST",
        body: formData,
      });

      if (proxyRes.ok) {
        response = proxyRes;
      } else {
        const errJson = await proxyRes.json().catch(() => ({}));
        lastError = errJson.detail || errJson.error || lastError || `HTTP ${proxyRes.status}`;
      }
    } catch (err: any) {
      lastError = err.message || lastError;
    }
  }

  if (!response || !response.ok) {
    throw new Error(lastError || "Background removal failed. Please try a different image.");
  }

  onProgress?.("Rendering transparent PNG output...");
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const baseName = file.name.substring(0, file.name.lastIndexOf(".")) || "image";
  const fileName = `${baseName}-xero-nobg.png`;

  return {
    blob,
    url,
    fileName,
    fileSize: blob.size,
  };
}

/**
 * ENDPOINT 3: Resolution Upscaler
 * POST https://api.xero-backnode1.de5.net/upscale
 * Accepts FormData with:
 *   - file (File, required)
 *   - target_width (integer, optional, default: 1920)
 * Returns: Upscaled JPEG image
 */
export async function upscaleImage(
  file: File,
  targetWidth: number = 1920,
  onProgress?: (message: string) => void
): Promise<ImageProcessResponse> {
  if (!file) {
    throw new Error("Please select an image file to upscale.");
  }

  onProgress?.(`Uploading image (Target Width: ${targetWidth}px)...`);

  const formData = new FormData();
  formData.append("file", file);
  formData.append("target_width", targetWidth.toString());

  let response: Response | null = null;
  let lastError = "";

  // 1. Direct call to live FastAPI backend
  try {
    onProgress?.(`Super-Resolution neural upscale to ${targetWidth}px...`);
    const directRes = await fetch(`${FASTAPI_BASE_URL}/upscale`, {
      method: "POST",
      body: formData,
    });

    if (directRes.ok) {
      response = directRes;
    } else {
      const errText = await directRes.text().catch(() => "");
      lastError = errText || `Server responded with HTTP ${directRes.status}`;
    }
  } catch (err: any) {
    lastError = err.message || "Direct connection failed";
  }

  // 2. Fallback via proxy route
  if (!response) {
    try {
      onProgress?.("Routing through server proxy tunnel...");
      const proxyRes = await fetch("/api/upscale", {
        method: "POST",
        body: formData,
      });

      if (proxyRes.ok) {
        response = proxyRes;
      } else {
        const errJson = await proxyRes.json().catch(() => ({}));
        lastError = errJson.detail || errJson.error || lastError || `HTTP ${proxyRes.status}`;
      }
    } catch (err: any) {
      lastError = err.message || lastError;
    }
  }

  if (!response || !response.ok) {
    throw new Error(lastError || "Upscaling failed. Please verify the image file format.");
  }

  onProgress?.("Finalizing upscaled image output...");
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const baseName = file.name.substring(0, file.name.lastIndexOf(".")) || "image";
  const fileName = `${baseName}-xero-upscaled-${targetWidth}w.jpg`;

  return {
    blob,
    url,
    fileName,
    fileSize: blob.size,
  };
}
