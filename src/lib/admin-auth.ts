import { createServerFn } from "@tanstack/react-start";

export const getAdminAuthStatus = createServerFn({ method: "GET" }).handler(async () => {
  const { checkAdminAuthServer } = await import("./admin-auth.server");
  return checkAdminAuthServer();
});

export const loginAdmin = createServerFn({ method: "POST" })
  .validator((data: { password: string }) => {
    if (!data || typeof data.password !== "string") {
      throw new Error("Password is required.");
    }
    return { password: data.password };
  })
  .handler(async ({ data }) => {
    const { loginAdminServer } = await import("./admin-auth.server");
    return loginAdminServer(data.password);
  });

export const logoutAdmin = createServerFn({ method: "POST" }).handler(async () => {
  const { logoutAdminServer } = await import("./admin-auth.server");
  return logoutAdminServer();
});
