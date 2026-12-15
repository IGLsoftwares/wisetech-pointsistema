import { PrismaPg } from '@prisma/adapter-pg';

/**
 * Cria o adaptador PostgreSQL a partir da DATABASE_URL.
 * O parâmetro `?schema=` define o schema das tabelas (padrão: public). Em provedores
 * que expõem o schema public por API (ex.: Supabase), use um schema dedicado.
 */
export function createPgAdapter(databaseUrl: string): PrismaPg {
  const url = new URL(databaseUrl);
  const schema = url.searchParams.get('schema') ?? undefined;
  url.searchParams.delete('schema');
  return new PrismaPg({ connectionString: url.toString(), max: Number(process.env.DATABASE_POOL_MAX ?? 10) }, schema ? { schema } : undefined);
}
