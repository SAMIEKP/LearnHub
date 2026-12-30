# LearnHub Python search algorithms

Install the Python dependencies and run the tests from this directory:

```bash
python3 -m pip install -r requirements.txt
python3 -m unittest -v
```

Start the search and assistant API on port `5001` (port `5000` is commonly
used by macOS services). For local development, fill in the backend values in
`backend/.env`, then load them and start the service from this directory:

```bash
set -a
. ../.env
set +a
python3 app.py
```

For deployment, set the same variables in the backend hosting environment.

The service exposes `GET /health` and `GET /search?q=biology`. Search reads
verified resources from the local SQLite database configured by
`DATABASE_PATH` and ranks them using their metadata and extracted PDF text.
Search responses contain public display metadata only; indexed text and
storage paths are not returned to the browser.

The React Home search and Scholastic repository use this endpoint to find
resources by metadata and extracted PDF text. Configure
`REACT_APP_SEARCH_API_URL` for the frontend and set `CLIENT_ORIGIN` to the
frontend origin allowed to reach this service. Search results return public
resource metadata only; document text remains on the server.

The service also exposes `POST /assistant/chat` for the LearnHub Assistant. It
extracts and caches text from verified uploaded PDFs, sends the verified library
to Gemini in bounded batches, and asks the model to find relevant evidence before
composing a chat-style answer. If Gemini is unavailable, the service returns
matching exact passages from verified resources when it can find them locally.
For explicit single-word definition or meaning questions only, if the verified
library has no mention of the word, it looks up an online dictionary entry and
uses Gemini to simplify it when available. The answer links to the dictionary's
source page. Other questions remain limited to LearnHub resources.
If no adequate evidence is available, it returns an uncertainty response instead
of using uncited general knowledge. The React app sends chat requests to the
authenticated Node backend, which forwards them to this Python service.
Resource titles and IDs are returned as clickable references below the answer.
Set `GEMINI_API_KEY` in
`backend/.env` for the Python service to call Gemini. Keep this key
server-side only; never put it in React environment variables or commit it.
Set a separate, strong `ASSISTANT_PROXY_KEY` in the Node and Python service
environments; the Node backend uses it to authenticate requests to Python.
Optionally set `GEMINI_MODEL` (defaults to `gemini-3.8-flash`) and
`GEMINI_FALLBACK_MODEL` (defaults to `gemini-3.5-flash-lite`). The assistant
uses the fallback model when Gemini reports a temporary overload, rate limit,
or network failure. If both Gemini models fail, it uses OpenAI when
`OPENAI_API_KEY` is configured. Set `OPENAI_MODEL` to override the default
`gpt-6-luna` model. OpenAI is called only after Gemini fails, and its API usage
is billed separately. Also set
`ASSISTANT_SERVICE_URL` (defaults to
`http://localhost:5001/assistant/chat`) for the Node backend. Configure
`DATABASE_PATH` for Python if the database is not at the default
`backend/data/learnhub.sqlite` location.

The Node backend authenticates the user's local session before proxying
assistant requests. Conversation history is request-only and is not stored by
LearnHub. A per-user, in-memory rate limit allows 10 requests per minute per
Python process; use a shared gateway or distributed limiter when deploying
multiple workers/replicas.

The request body accepts a `question`, optional `context` for the resource
currently being viewed, and recent `history`. Context helps rank the viewed
resource but does not restrict general questions to it. The API loads resource
descriptions from the local database; clients cannot submit resource text. If
no relevant resource descriptions exist, it returns a plain uncertainty
response without calling Gemini.

Search example:

```bash
curl 'http://localhost:5001/search?q=biology&page=1&per_page=20'
```

The response includes `query`, `page`, `per_page`, `total`, and ranked
`results`. `POST /search` remains available for local testing with a JSON
`resources` array. The fitted TF-IDF index is cached in-process by the
resource content fingerprint, so repeated searches reuse the same index.
The cache keeps the four most recent resource snapshots. Search also applies
standard-library fuzzy token matching for common misspellings.

The search API returns verified local resources and opens no files directly;
clients can use the returned IDs and public metadata to open a resource in the
existing resource detail view.

`rank_resources(resources, query)` uses scikit-learn's standard,
smoothed `TfidfVectorizer` with unigram and bigram features. It returns
resources ranked by `score`, with `cosine_similarity` and the top ten TF-IDF
`keywords`.
