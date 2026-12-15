import { detectDelimiter, parseDateTime, parseDelimited } from './parse';

describe('importação: leitura de arquivos', () => {
  it('detecta separador e lê CSV com aspas e BOM', () => {
    const f = parseDelimited('﻿matricula;data;hora\r\n"DEMO-001";02/03/2026;08:01\nDEMO-002;02/03/2026;"08;05"\n\n');
    expect(f.delimiter).toBe(';');
    expect(f.headers).toEqual(['matricula', 'data', 'hora']);
    expect(f.rows).toHaveLength(2);
    expect(f.rows[1].hora).toBe('08;05');
  });

  it('TXT com tabulação e cabeçalhos repetidos', () => {
    expect(detectDelimiter('a\tb\tc')).toBe('\t');
    expect(parseDelimited('id\thora\thora\n1\t08:00\t12:00').headers).toEqual(['id', 'hora', 'hora (2)']);
  });

  it('valida data/hora e rejeita datas inexistentes', () => {
    expect(parseDateTime('02/03/2026', '08:01', 'DMY')).toEqual({ date: '2026-03-02', minutes: 481, seconds: 0 });
    expect(parseDateTime('2026-03-02 17:30:15', undefined, 'YMD')).toEqual({ date: '2026-03-02', minutes: 1050, seconds: 15 });
    expect(parseDateTime('31/02/2026', '08:00', 'DMY')).toHaveProperty('error');
    expect(parseDateTime('02/03/2026', '25:00', 'DMY')).toHaveProperty('error');
    expect(parseDateTime('ontem', '08:00', 'DMY')).toHaveProperty('error');
  });
});
