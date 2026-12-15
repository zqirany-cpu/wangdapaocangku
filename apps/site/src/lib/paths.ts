const base = import.meta.env.BASE_URL.replace(/\/$/, "");

export const sitePath = (path: string) => base + "/" + path.replace(/^\//, "");
export const mediaPath = (file: string) => sitePath("media/" + encodeURIComponent(file));
export const photoPath = (id: string) => sitePath("photos/view/" + encodeURIComponent(id) + "/");
