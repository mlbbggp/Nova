# Nova AI Chatbot

A responsive HTML/CSS/JavaScript chatbot with a Node.js/Express backend proxy for an **OpenAI-compatible** FreeLLMAPI gateway.

## Features

- Responsive dark UI with animated interactions
- Chat history saved in browser local storage
- Suggested prompts, new chat, mobile sidebar
- API key kept on the server, never sent to the browser
- Configurable gateway endpoint and model
- Request validation, 60-second timeout, and rate limiting
- Render deployment configuration

## Requirements

- Node.js 20+
- A FreeLLMAPI gateway endpoint that supports the OpenAI-compatible `POST /v1/chat/completions` request format
- Gateway API key and model identifier

## Configure locally

1. Extract the project.
2. Install dependencies:

   ```bash
   npm install
   ```

3. Copy `.env.example` to `.env`.
4. Fill in the gateway settings:

   ```env
   FREELLM_API_URL=https://YOUR-PUBLIC-FREELLMAPI-HOST/v1
   FREELLM_API_KEY=freellmapi-your-unified-key
   FREELLM_MODEL=auto
   ```

   FreeLLMAPI documents the OpenAI-compatible chat endpoint as `/v1/chat/completions`, a unified Bearer key from its Keys dashboard, and `auto` as the automatic model selector. This app accepts either the `/v1` base URL or the full `/v1/chat/completions` URL and appends the endpoint when needed. The hostname must be publicly reachable from Render; `localhost` on Render points to the Render container, not your separate FreeLLMAPI machine.

5. Start the app:

   ```bash
   npm start
   ```

6. Open `http://localhost:3000`.

For development with automatic server restart:

```bash
npm run dev
```

## Deploy to Render using GitHub

1. Create a new GitHub repository.
2. Upload/push all project files. Do **not** upload `.env`.
3. In Render, choose **New → Web Service** and connect the repository.
4. Render detects `render.yaml`, or configure manually:
   - Runtime: Node
   - Build command: `npm install`
   - Start command: `npm start`
   - Health check path: `/api/health`
5. Add these environment variables in Render → Environment:

   | Key | Value |
   |---|---|
   | `FREELLM_API_URL` | Full OpenAI-compatible chat-completions endpoint |
   | `FREELLM_API_KEY` | Your private gateway key |
   | `FREELLM_MODEL` | Model identifier provided by your gateway |
   | `NODE_ENV` | `production` |

6. Save changes and deploy. Open your Render URL and send a test message.

## API routes

### `GET /api/health`

Returns app health and whether required gateway settings are present. It does not return the API key or endpoint.

### `POST /api/chat`

Request:

```json
{
  "messages": [
    { "role": "user", "content": "Hello!" }
  ]
}
```

Response:

```json
{
  "reply": "Hello! How can I help?",
  "model": "your_model_id"
}
```

## Gateway compatibility

The backend sends:

- `Authorization: Bearer YOUR_API_KEY`
- `Content-Type: application/json`
- JSON body containing `model`, `messages`, and `temperature`

It reads assistant text from `choices[0].message.content`, `choices[0].text`, or `output_text`.

If your FreeLLMAPI provider uses a different endpoint, authentication header, request schema, or response schema, adjust the upstream request/response mapping in `server.js` to match its official documentation.

## Troubleshooting

- **Gateway not configured:** verify all three `FREELLM_*` variables are set in Render.
- **401/403:** check the API key and the provider's required authentication format.
- **404:** check that `FREELLM_API_URL` is the full correct endpoint.
- **Model error:** verify `FREELLM_MODEL` is a model ID enabled for your key.
- **Invalid response:** confirm the provider returns one of the supported response fields.
- **Timeout:** check gateway availability and provider response time.

## Security notes

- Keep `.env` out of GitHub. The included `.gitignore` excludes it.
- Set the API key only in Render environment variables for production.
- Do not put private API keys in `public/app.js`, `index.html`, or other browser files.
- The chat route is rate-limited to 20 requests per minute per client IP. Adjust this limit for your deployment and usage.
