import { expect, type APIRequestContext } from "@playwright/test";

export async function checkPublicRedirects(request: APIRequestContext) {
  const query = "?q=health%20care&tag=a&tag=b&next=https%3A%2F%2Fexample.test";
  for (const path of ["/explore", "/guides"]) {
    for (const method of ["GET", "HEAD"]) {
      const response = await request.fetch(path + query, {
        method,
        maxRedirects: 0,
      });
      expect(response.status()).toBe(308);
      expect(response.headers().location).toBe("/app" + path + query);
    }
    const destination = await request.get(path + "/");
    expect(destination.status()).toBe(200);
    expect(new URL(destination.url()).pathname).toBe("/app" + path);
    expect((await request.get(path + "/missing")).status()).toBe(404);
  }
}
