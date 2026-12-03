> **ARCHIVED 2026-12-01.** Principles folded into `CLAUDE.md` section 6 and the "Data safety rules" in `docs/ARCHITECTURE.md`. Several items here (audit logs, encryption, rate limiting) were aspirational and are tracked in `docs/DEVELOPMENT_PLAN.md` Phase 1. History only.

# Security Principles (original)

Authentication via Supabase Auth. Row Level Security. Environment variables only. No secrets in source code. Validate all inputs. Rate limit AI endpoints. Encrypt sensitive data. Follow least privilege. Audit logs. Secure API keys.
