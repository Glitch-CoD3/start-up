# RAG chat widget

The storefront widget calls the assistant API implemented in the repository's `Ragsystem` folder.

## Local development

1. Configure the backend's `.env` and run `npm run server` from `Ragsystem` (default port `3001`).
2. Set `VITE_RAG_API_URL=/api/rag` in the shop's `.env`.
3. Run the shop dev server. Vite proxies `/api/rag` to `http://localhost:3001/assistent`.

## API contract

The widget sends `POST` JSON to the configured endpoint:

```json
{ "message": "User question", "sessionId": "optional-session-id" }
```

It returns the assistant response and session ID, with catalog results included when relevant:

```json
{
  "assistant": "Assistant response",
  "sessionId": "session-id",
  "categories": [{ "name": "Sun-Glass", "slug": "sun-glass" }],
  "products": [{ "id": "product-id", "name": "Sunglasses", "category": "Sun-Glass", "price": 700, "stock": 4, "slug": "sunglasses" }],
  "relatedProducts": []
}
```

The widget displays category links and clickable product results when returned. The session ID is sent with later messages to preserve the backend conversation. For deployment, set `VITE_RAG_API_URL` to the assistant endpoint URL or a same-origin proxy route. If the endpoint is on a different origin, configure backend CORS to allow the storefront origin.

## Troubleshooting

If the widget reports HTTP 502, 503, or 504, the assistant endpoint or proxy is unavailable. For local development, start the RAG backend in a separate terminal with `npm run server` from `Ragsystem` and confirm `http://localhost:3001/health` returns `{"status":"ok"}`. If it does not start, check that its `.env` contains the required model and Pinecone settings and that the configured index is available.

The Vite proxy only runs during shop development. In production, deploy the RAG API and point `VITE_RAG_API_URL` to its reachable endpoint, or configure a production reverse proxy for `/api/rag`.
