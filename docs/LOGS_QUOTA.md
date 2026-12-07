# Quota Logs Ingest Supabase — réduire le volume de logs

Supabase facture l'**ingestion de logs** : le volume total de données de log que la
plateforme ingère sur tous les services du projet (Postgres, API gateway, Auth, Storage,
Realtime, Edge Functions). Tarif : **1 GB inclus sur Free**, 20 GB sur Pro/Team, puis
0,50 $/GB facturé au byte. Période de grâce : le billing ne démarre qu'au début 2027,
donc un dépassement aujourd'hui = email + Fair Use, pas de coupure.

> Ce qui **ne réduit pas** l'ingestion : supprimer des logs, baisser la rétention,
> brancher un Log Drain (c'est un flux de sortie, séparé). Seul le volume produit
> avant l'ingestion compte : requêtes REST, requêtes SQL loguées, erreurs, cron.

## Ce que consomme Bitbrawler

Chaque requête PostgREST (`supabase.from(...)`, `.rpc(...)`) = **une ligne de log
API gateway**. Le cron `/api/idle-processor` interroge la base toutes les N minutes.

| Source | Volume avant correctif | Après correctif |
|---|---|---|
| Cron idle, 1 run / minute | 1 SELECT + 25 × (SELECT + UPDATE) ≈ **73 000 req/jour** | 1 SELECT + 1 RPC par run de 12 min ≈ **250 req/jour** |
| Sync client (`DEBOUNCE_SYNC_MS`) | 2 req / 30 s / joueur actif | 2 req / 60 s |
| `telemetry_events` absente | 1 requête 4xx par événement | 1 requête puis silence (backoff 24 h) |
| Bot engine / daily reset / QA | inchangé, volume marginal | inchangé |

## Correctifs appliqués

1. **Cron toutes les 12 minutes** (`IDLE_SWEEP_WINDOW_MS`), plus jamais 1 minute. Un
   personnage ne peut recevoir qu'une tranche de budget offline toutes les 12 min : un
   cron plus rapide n'accorde rien de plus et multiplie les lignes de log d'autant.
2. **Écriture batch** — `apply_idle_updates` (voir
   `supabase/migrations/20261205_apply_idle_updates_rpc.md`). La simulation reste en
   TypeScript, la fonction applique les lignes calculées en un seul appel, avec le même
   anti-conflit (`last_idle_check` inchangé). Tant que la migration n'est pas exécutée,
   `api/idle-processor.ts` retombe automatiquement sur l'ancien chemin (`mode: 'legacy'`).
3. **`DEBOUNCE_SYNC_MS` 30 s → 60 s** — deux fois moins de SELECT+UPDATE par joueur.
4. **Backoff télémétrie** — tant que `telemetry_events` n'existe pas, le client envoie,
   apprend le `202 migration_pending` et se tait 24 h (`localStorage`).

## Côté Postgres (à vérifier une fois, dans le SQL Editor)

Les réglages suivants sont responsables de la majorité du volume sur la plupart des
projets. Lire les valeurs, ne baisser que ce qui a été monté pour un debug ponctuel :

```sql
SELECT name, setting FROM pg_settings WHERE name IN (
  'log_statement', 'log_min_duration_statement', 'log_min_messages',
  'log_connections', 'log_disconnections', 'log_autovacuum_min_duration',
  'log_temp_files', 'log_lock_waits'
);
SELECT name, setting FROM pg_settings WHERE name LIKE 'pgaudit.%';
```

| Réglage | Valeur saine | Pourquoi |
|---|---|---|
| `log_statement` | `none` (ou `mod`) | `all` logue chaque requête SQL en clair |
| `log_min_duration_statement` | `1000` (ms) | `0` logue absolument tout |
| `log_min_messages` | `warning` | `debug`/`info` produit un flux continu |
| `log_connections` / `log_disconnections` | `off` | une ligne par connexion, très bruyant sans pooler |
| `pgaudit.log` | vide (`off`) | audit verbeux, indépendant de `log_statement` |

⚠️ Si une fonction PL/pgSQL appelée souvent fait `RAISE NOTICE` ou `RAISE LOG`, elle
génère une ligne de log à chaque appel, indépendamment de ces réglages.

## Vérifier dans le Dashboard

1. **Usage** → sélectionner le projet → courbe **Logs Ingest** du cycle en cours.
2. **Logs → Log Explorer** → changer de **source** (API Gateway, Postgres, Auth, Realtime)
   pour voir laquelle domine. Côté API Gateway, grouper sur `request.path` :
   `/rest/v1/characters` doit écraser le reste.
3. Comparer le profil horaire : un pic net toutes les 12 min = cron, un bruit continu
   = trafic client.

## Bon à savoir

- Le plan Free n'est **pas facturé** au-delà de 1 GB : notification par email + période
  de grâce (Fair Use Policy). Le plan Pro inclut 20 GB puis facture au byte.
- L'allocation **Logs Query** = 100 × l'allocation d'ingestion : réduire l'ingestion
  réduit aussi ce qu'on peut interroger.
- Après un changement de réglage serveur, attendre 1 à 2 jours avant de conclure :
  le volume varie naturellement d'un jour à l'autre.