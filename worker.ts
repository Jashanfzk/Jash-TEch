interface Env {
  ASSETS: {
    fetch(request: Request): Promise<Response>;
  };
  API_ORIGIN: string;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      const apiUrl = new URL(`${url.pathname}${url.search}`, env.API_ORIGIN);
      return fetch(new Request(apiUrl, request));
    }

    return env.ASSETS.fetch(request);
  },
};
