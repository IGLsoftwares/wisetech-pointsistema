import { config } from 'dotenv';
import { resolve } from 'node:path';

// Testes de integração usam SEMPRE o banco de testes (.env.test), nunca o de desenvolvimento.
config({ path: resolve(__dirname, '../.env.test'), override: true, quiet: true });
