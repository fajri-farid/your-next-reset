import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("registerAppServiceWorker", () => {
  it("clears failed registration cache so a subsequent retry succeeds", async () => {
    const readyRegistration = { scope: "/" } as ServiceWorkerRegistration;
    const register = vi
      .fn()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(readyRegistration);

    vi.stubGlobal("navigator", {
      serviceWorker: {
        register,
        ready: Promise.resolve(readyRegistration),
      },
    });

    const { registerAppServiceWorker } = await import("../service-worker");

    expect(await registerAppServiceWorker()).toBeNull();
    expect(await registerAppServiceWorker()).toBe(readyRegistration);
    expect(register).toHaveBeenCalledTimes(2);
  });
});
