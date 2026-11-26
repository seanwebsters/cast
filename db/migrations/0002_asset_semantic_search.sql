-- Semantic search over the asset library. Asset embeddings use the local
-- lexical model (cast-local-hash-512) so search works without a provider;
-- knowledge retrieval for generation uses knowledge_chunks instead.
alter table assets add column embedding vector(512);
create index on assets(org_id, status);
