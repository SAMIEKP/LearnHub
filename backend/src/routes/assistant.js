import { Router } from 'express';
import { env } from '../config/env.js';
import { requireAuth } from '../middleware/requireAuth.js';

const router = Router();
const MAX_QUESTION_LENGTH = 1000;
const MAX_HISTORY_TURNS = 6;
const MAX_HISTORY_TEXT_LENGTH = 1000;
const MAX_CONTEXT_FIELD_LENGTH = 200;
const CONTEXT_FIELDS = new Set(['resource_id', 'title', 'subject', 'topic', 'resource_type']);

function validatePayload(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return 'Request body must be a JSON object.';
  }
  if (Object.keys(payload).some((key) => !['question', 'context', 'history', 'conversation_id'].includes(key))) {
    return 'Request contains an unsupported field.';
  }
  if (typeof payload.question !== 'string' || !payload.question.trim()) {
    return 'question must be a non-empty string.';
  }
  if (payload.question.length > MAX_QUESTION_LENGTH) {
    return 'question must be 1000 characters or fewer.';
  }
  if (payload.context !== undefined && (
    !payload.context
    || typeof payload.context !== 'object'
    || Array.isArray(payload.context)
    || Object.entries(payload.context).some(([key, value]) => (
      !CONTEXT_FIELDS.has(key)
      || typeof value !== 'string'
      || value.length > MAX_CONTEXT_FIELD_LENGTH
    ))
  )) {
    return 'context contains an invalid field.';
  }
  if (payload.history !== undefined && (
    !Array.isArray(payload.history)
    || payload.history.length > MAX_HISTORY_TURNS
    || payload.history.some((turn) => (
      !turn
      || typeof turn !== 'object'
      || Array.isArray(turn)
      || !['user', 'model'].includes(turn.role)
      || typeof turn.content !== 'string'
      || turn.content.length > MAX_HISTORY_TEXT_LENGTH
    ))
  )) {
    return 'history must contain up to six user/model text turns of 1000 characters or fewer.';
  }
  return '';
}

router.post('/chat', requireAuth, async (request, response) => {
  const validationError = validatePayload(request.body);
  if (validationError) {
    response.status(400).json({ error: validationError });
    return;
  }
  if (!env.assistantProxyKey) {
    response.status(503).json({ error: 'The LearnHub Assistant is not configured yet.' });
    return;
  }

  try {
    const serviceResponse = await fetch(env.assistantServiceUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-LearnHub-Assistant-Key': env.assistantProxyKey,
      },
      body: JSON.stringify({ ...request.body, user_id: request.user.id }),
      signal: AbortSignal.timeout(105000),
    });
    const result = await serviceResponse.json();
    response.status(serviceResponse.status).json(result);
  } catch (error) {
    console.error('LearnHub Assistant service request failed:', error);
    response.status(503).json({
      error: 'The LearnHub Assistant is temporarily unavailable. Please try again.',
    });
  }
});

export default router;
