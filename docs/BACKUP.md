# WiseTech Point — Guia de backup e restauração

## Backup automático

O serviço `backup` do Docker Compose executa `database/scripts/backup.sh`:

- na inicialização e depois a cada `BACKUP_INTERVAL_HOURS` (padrão 24 h);
- gera `wisetech_point_AAAAMMDD_HHMMSS.dump` (formato custom do `pg_dump`, compactado) em `BACKUP_HOST_DIR` (padrão `./backups`);
- **verifica** o arquivo com `pg_restore --list` antes de considerá-lo válido e grava o checksum `.sha256`;
- remove backups mais antigos que `BACKUP_RETENTION_DAYS` (padrão 30).

Backup manual imediato:

```bash
docker compose exec backup /scripts/backup.sh
```

Acompanhar:

```bash
docker compose logs -f backup
```

## Cópia externa (obrigatória em produção)

Backups no mesmo servidor não protegem contra perda do servidor. Copie diariamente a pasta `backups/` para outro local (armazenamento em nuvem com criptografia, NAS, etc.) e mantenha ao menos uma cópia fora do escritório. Os arquivos contêm dados pessoais: armazene-os criptografados e com acesso restrito.

## Restauração

> A restauração **substitui os dados** do banco de destino. Teste primeiro em um banco separado.

Teste de restauração em um banco separado (não afeta o banco em uso):

```bash
docker compose exec db sh -c 'createdb -U $POSTGRES_USER restore_check'
```

```bash
docker compose exec -e PGDATABASE=restore_check backup /scripts/restore.sh /backups/ARQUIVO.dump --confirm
```

Restauração no banco principal (com a API parada para evitar gravações durante o processo):

```bash
docker compose stop api
```

```bash
docker compose exec backup /scripts/restore.sh /backups/ARQUIVO.dump --confirm
```

```bash
docker compose start api
```

O script confere o checksum, restaura em uma única transação (falha = nada é alterado) e exige `--confirm`.

## Rotina recomendada

| Frequência | Ação |
|---|---|
| Diária | Backup automático + cópia externa |
| Mensal | Teste de restauração em banco separado (conferir contagem de colaboradores e marcações) |
| A cada atualização | Backup manual antes de aplicar a nova versão |
