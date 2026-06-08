import { auditE14Forms } from './e14Auditor.js';
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import path from 'path';
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const mockTables = [
  { table_number: 1, registered_voters: 200 },
  { table_number: 2, registered_voters: 150 },
  { table_number: 3, registered_voters: 300 },
  { table_number: 4, registered_voters: 180 },
  { table_number: 5, registered_voters: 120 },
];
const mockForms = [
  { id: 'uuid-1', table_id: 1, candidate_a_votes: 80,  candidate_b_votes: 70,  blank_votes: 30, null_votes: 20 },
  { id: 'uuid-2', table_id: 2, candidate_a_votes: 60,  candidate_b_votes: 50,  blank_votes: 20, null_votes: 20 },
  { id: 'uuid-3', table_id: 3, candidate_a_votes: 120, candidate_b_votes: 100, blank_votes: 50, null_votes: 30 },
  { id: 'uuid-4', table_id: 4, candidate_a_votes: 90,  candidate_b_votes: 85,  blank_votes: 25, null_votes: 10 },
  { id: 'uuid-5', table_id: 5, candidate_a_votes: 70,  candidate_b_votes: 60,  blank_votes: 20, null_votes: 15 },
];
const smartMockClient = {
  from(tableName) {
    return {
      select(_cols) {
        const result = tableName === 'polling_tables'
          ? { data: mockTables, error: null }
          : { data: mockForms,  error: null };
        return Object.assign(Promise.resolve(result), {
          order(_col, _opts) { return Promise.resolve(result); }
        });
      },
    };
  },
};

describe('TEST 1 - Deteccion de Fraude Electoral', () => {
  test('debe detectar fraude cuando votos_totales > votantes_registrados', async () => {
    const result = await auditE14Forms(smartMockClient);
    expect(result.fraudDetected).toBe(true);
    expect(result.fraudulentTables).toContain(4);
    expect(result.fraudulentTables).toContain(5);
    console.log('FRAUDE en mesas:', result.fraudulentTables);
  });
});

describe('TEST 2 - Validacion de Mesas Legitimas', () => {
  test('no debe marcar fraude en mesas donde votos <= votantes_registrados', async () => {
    const result = await auditE14Forms(smartMockClient);
    const mesa1 = result.details.find(d => d.tableNumber === 1);
    const mesa2 = result.details.find(d => d.tableNumber === 2);
    const mesa3 = result.details.find(d => d.tableNumber === 3);
    expect(mesa1.isFraud).toBe(false);
    expect(mesa2.isFraud).toBe(false);
    expect(mesa3.isFraud).toBe(false);
    console.log('Mesas integras:', [1,2,3]);
  });
});

describe('TEST 3 - Estructura del Resultado', () => {
  test('debe retornar fraudDetected, fraudulentTables y details', async () => {
    const result = await auditE14Forms(smartMockClient);
    expect(result).toHaveProperty('fraudDetected');
    expect(result).toHaveProperty('fraudulentTables');
    expect(result).toHaveProperty('details');
    expect(Array.isArray(result.details)).toBe(true);
    console.log('Total mesas auditadas:', result.details.length);
  });
});

describe('TEST 4 - Conexion Real a Supabase', () => {
  const URL = process.env.SUPABASE_URL;
  const KEY = process.env.SUPABASE_ANON_KEY;
  const credencialesOk = URL && KEY && !URL.includes('TU_PROJECT_ID');

  if (!credencialesOk) {
    test.skip('OMITIDO - configura .env con credenciales reales de Supabase', () => {});
  } else {
    test('debe conectarse y detectar fraude en datos reales', async () => {
      const supabase = createClient(URL, KEY);
      const result = await auditE14Forms(supabase);
      console.log('Mesas auditadas:', result.details.length);
      console.log('Fraude detectado:', result.fraudDetected);
      result.details.forEach(d => console.log(
        (d.isFraud ? 'FRAUDE' : 'OK') + ' Mesa ' + d.tableNumber + ': ' + d.totalVotes + '/' + d.registeredVoters
      ));
      expect(result).toHaveProperty('fraudDetected');
      expect(result.fraudDetected).toBe(true);
    });
  }
});
