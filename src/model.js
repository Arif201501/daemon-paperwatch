// Model provider switch — free tiers only, no paid API, no card.
// Priority: 1) DeepSeek via TokenRouter (already connected, unlimited key),
// 2) Gemini free tier, 3) NVIDIA NIM free tier, 4) deterministic extractive
// stub (no key at all — this is what --demo and the judge's zero-key run use).
// The stub is LABELED as a stub in every note it writes; it never pretends
// to be a model. Post-kickoff TODO: implement providers 1-3 behind this
// same interface (input: item, output: { model, body, limits }).
'use strict';

function extractiveStub(item) {
  // Deterministic, no-network summary: first substantive sentences.
  const text = item.body.replace(/\s+/g, ' ').trim();
  const sentences = text.match(/[^.!?]+[.!?]+/g) || [text.slice(0, 400)];
  const picked = sentences.slice(0, 3).join(' ').trim();
  return {
    model: 'stub-extractive (no model key configured)',
    body: picked || '(no substantive text found)',
    limits: '- Stub summary only: first sentences of the paper, no interpretation. Use a live model for a real brief.',
  };
}

async function summariseWithModel(item, { trace, guard }) {
  const provider = (process.env.PAPERWATCH_MODEL || 'auto').toLowerCase();

  // TODO (post-kickoff): implement 'deepseek' (TokenRouter OpenAI-compatible
  // endpoint, key TOKENROUTER_API_KEY), 'gemini' (GEMINI_API_KEY),
  // 'nvidia' (NVIDIA NIM, NVIDIA_API_KEY). Each must: count the call via
  // guard.countModelCall(), respect the budget, and return { model, body, limits }.
  if (provider !== 'auto' && provider !== 'stub') {
    trace.event('model.unimplemented-provider', { provider, fallback: 'stub-extractive' });
  }

  guard.countModelCall();
  return extractiveStub(item);
}

module.exports = { summariseWithModel, extractiveStub };
