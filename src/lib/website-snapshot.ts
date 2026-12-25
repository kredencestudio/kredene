import { createServerFn } from "@tanstack/react-start";

export const fetchWebsiteSnapshot = createServerFn({ method: "POST" })
  .validator((data: { url: string }) => {
    if (!data || typeof data.url !== "string") {
      throw new Error("Website URL is required.");
    }
    return { url: data.url };
  })
  .handler(async ({ data }) => {
    const { fetchWebsiteSnapshotServer } = await import("./website-snapshot.server");
    return fetchWebsiteSnapshotServer(data.url);
  });
