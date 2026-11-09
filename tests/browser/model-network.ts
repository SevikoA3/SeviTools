import { expect, type Page, type Request } from "@playwright/test";

export function recordRequests(page: Page) {
  const requests: Request[] = [];
  page.on("request", (request) => requests.push(request));
  return requests;
}

const local = (request: Request) =>
  request.url().startsWith("http://127.0.0.1:4174/") ||
  request.url().startsWith("blob:");

export function expectLocalRequests(requests: Request[]) {
  expect(
    requests
      .filter((request) => request.method() !== "GET" || !local(request))
      .map((request) => ({
        method: request.method(),
        url: request.url().split("?")[0],
      })),
  ).toEqual([]);
}

export function expectPinnedDownloads(
  requests: Request[],
  urls: readonly string[],
) {
  for (const url of urls)
    expect(requests.some((request) => request.url() === url)).toBe(true);
  for (const request of requests) {
    if (local(request)) continue;
    let original = request;
    while (original.redirectedFrom()) original = original.redirectedFrom()!;
    expect(urls).toContain(original.url());
    expect(request.method()).toBe("GET");
    expect(request.postData()).toBeNull();
  }
}
