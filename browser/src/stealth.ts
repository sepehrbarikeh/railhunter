import type { BrowserContext, Page } from "playwright";

export const DEFAULT_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

export const DEFAULT_ACCEPT_LANGUAGE = "fa-IR,fa;q=0.9,en-US;q=0.8,en;q=0.7";

export function buildBrowserHeaders(acceptLanguage = DEFAULT_ACCEPT_LANGUAGE): Record<string, string> {
  return {
    "Accept-Language": acceptLanguage,
    "Upgrade-Insecure-Requests": "1",
    "sec-ch-ua": '"Google Chrome";v="131", "Chromium";v="131", "Not_A Brand";v="24"',
    "sec-ch-ua-mobile": "?0",
    "sec-ch-ua-platform": '"Windows"',
  };
}

/**
 * Stronger stealth init script applied to every new document/frame.
 * Covers the most common detection vectors used by Iranian sites and Cloudflare-like WAFs.
 */
export async function applyContextStealth(context: BrowserContext, userAgent: string): Promise<void> {
  await context.addInitScript(
    ({ ua }) => {
      const defineProp = (obj: object, key: string, value: unknown) => {
        try {
          Object.defineProperty(obj, key, {
            get: () => value,
            configurable: true,
          });
        } catch {
          // ignore
        }
      };

      // 1. navigator.webdriver → undefined (most important single signal)
      try {
        Object.defineProperty(navigator, "webdriver", {
          get: () => undefined,
          configurable: true,
        });
      } catch {
        // ignore
      }

      // 2. Hardware / locale consistency
      defineProp(navigator, "platform", "Win32");
      defineProp(navigator, "hardwareConcurrency", 8);
      defineProp(navigator, "deviceMemory", 8);
      defineProp(navigator, "maxTouchPoints", 0);
      defineProp(navigator, "language", "fa-IR");
      defineProp(navigator, "languages", Object.freeze(["fa-IR", "fa", "en-US", "en"]));
      defineProp(navigator, "vendor", "Google Inc.");
      defineProp(navigator, "vendorSub", "");
      defineProp(navigator, "productSub", "20030107");
      defineProp(navigator, "doNotTrack", null);

      // 3. window.chrome (desktop Chrome always has it)
      const w = window as unknown as Record<string, unknown>;
      if (!w.chrome) {
        w.chrome = {
          runtime: {
            connect: () => {},
            sendMessage: () => {},
            id: undefined,
          },
          app: {
            isInstalled: false,
            InstallState: { DISABLED: "disabled", INSTALLED: "installed", NOT_INSTALLED: "not_installed" },
            RunningState: { CANNOT_RUN: "cannot_run", READY_TO_RUN: "ready_to_run", RUNNING: "running" },
          },
          csi: () => ({}),
          loadTimes: () => ({}),
        };
      }

      // 4. Permissions API (notifications / geolocation often checked)
      try {
        const originalQuery = window.navigator.permissions.query.bind(window.navigator.permissions);
        // @ts-ignore
        window.navigator.permissions.query = (parameters: PermissionDescriptor) => {
          if (parameters.name === "notifications") {
            return Promise.resolve({ state: Notification.permission, onchange: null } as PermissionStatus);
          }
          return originalQuery(parameters);
        };
      } catch {
        // ignore
      }

      // 5. Plugins / MimeTypes (empty or realistic length helps)
      try {
        defineProp(navigator, "plugins", {
          length: 3,
          item: () => null,
          namedItem: () => null,
          refresh: () => {},
        });
        defineProp(navigator, "mimeTypes", { length: 2, item: () => null, namedItem: () => null });
      } catch {
        // ignore
      }

      // 6. WebGL vendor / renderer
      const patchWebGL = (proto: { getParameter?: (...args: unknown[]) => unknown } | undefined) => {
        if (!proto || typeof proto.getParameter !== "function") return;
        const orig = proto.getParameter;
        proto.getParameter = function (this: unknown, pname: unknown) {
          if (pname === 0x9245) return "Google Inc. (NVIDIA)"; // UNMASKED_VENDOR_WEBGL
          if (pname === 0x9246) {
            return "ANGLE (NVIDIA, NVIDIA GeForce GTX 1650 Direct3D11 vs_5_0 ps_5_0, D3D11)";
          }
          return orig.apply(this, [pname]);
        };
      };
      // @ts-ignore
      patchWebGL(WebGLRenderingContext?.prototype);
      // @ts-ignore
      patchWebGL(WebGL2RenderingContext?.prototype);

      // 7. Canvas noise (very light, non-destructive)
      const origToDataURL = HTMLCanvasElement.prototype.toDataURL;
      HTMLCanvasElement.prototype.toDataURL = function (this: HTMLCanvasElement, type?: string, quality?: unknown) {
        try {
          const ctx = this.getContext("2d");
          if (ctx && this.width > 16 && this.height > 16) {
            const img = ctx.getImageData(0, 0, 2, 2);
            img.data[0] = (img.data[0] + 1) % 256;
            ctx.putImageData(img, 0, 0);
          }
        } catch {
          // ignore
        }
        return origToDataURL.call(this, type, quality);
      };

      // 8. AudioContext fingerprint noise
      try {
        const OrigAudioContext = window.AudioContext || (window as any).webkitAudioContext;
        if (OrigAudioContext) {
          // light touch only – full audio spoofing is fragile
          const origGetChannelData = AudioBuffer.prototype.getChannelData;
          AudioBuffer.prototype.getChannelData = function (this: AudioBuffer, channel: number) {
            const data = origGetChannelData.call(this, channel);
            if (data.length > 0) {
              data[0] = data[0] + 0.0000001;
            }
            return data;
          };
        }
      } catch {
        // ignore
      }

      // 9. Iframe contentWindow (some detectors check for proxy differences)
      try {
        const originalContentWindow = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, "contentWindow");
        if (originalContentWindow?.get) {
          Object.defineProperty(HTMLIFrameElement.prototype, "contentWindow", {
            get: function () {
              const win = originalContentWindow.get!.call(this);
              if (win) {
                try {
                  Object.defineProperty(win.navigator, "webdriver", { get: () => undefined });
                } catch {
                  // ignore
                }
              }
              return win;
            },
          });
        }
      } catch {
        // ignore
      }

      // 10. Connection / NetworkInformation (optional but common)
      try {
        if (!(navigator as any).connection) {
          defineProp(navigator, "connection", {
            effectiveType: "4g",
            rtt: 50,
            downlink: 10,
            saveData: false,
          });
        }
      } catch {
        // ignore
      }

      void ua;
    },
    { ua: userAgent },
  );
}

/**
 * CDP-level overrides so User-Agent, Client Hints and platform stay consistent
 * between HTTP headers and JavaScript.
 */
export async function applyPageCdpStealth(page: Page, userAgent: string): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send("Network.enable");
    await cdp.send("Network.setUserAgentOverride", {
      userAgent,
      acceptLanguage: DEFAULT_ACCEPT_LANGUAGE,
      platform: "Windows",
      userAgentMetadata: {
        brands: [
          { brand: "Google Chrome", version: "131" },
          { brand: "Chromium", version: "131" },
          { brand: "Not_A Brand", version: "24" },
        ],
        fullVersionList: [
          { brand: "Google Chrome", version: "131.0.6778.86" },
          { brand: "Chromium", version: "131.0.6778.86" },
          { brand: "Not_A Brand", version: "24.0.0.0" },
        ],
        platform: "Windows",
        platformVersion: "15.0.0",
        architecture: "x86",
        model: "",
        mobile: false,
        bitness: "64",
        wow64: false,
      },
    });

    // Extra: disable automation-related features if still present
    await cdp.send("Page.addScriptToEvaluateOnNewDocument", {
      source: `
        Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
      `,
    }).catch(() => undefined);
  } finally {
    await cdp.detach().catch(() => undefined);
  }
}
