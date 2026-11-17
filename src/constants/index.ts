/** Every call goes through the merchant gateway (the service hosts reject signed-in calls). */
export const SERVER_URL = "https://spinstrip-merchant-gateway.fly.dev/api/v1";

/** Customer-facing site, for "view on site" links. */
export const PUBLIC_SITE_URL = (process.env.NEXT_PUBLIC_PUBLIC_SITE_URL || "https://places.spinstrip.com").replace(/\/+$/, "");
