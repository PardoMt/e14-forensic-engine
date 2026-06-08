import dotenv from 'dotenv';
dotenv.config();

export async function auditE14Forms(supabaseClient) {
  const { data: tables, error: tablesError } = await supabaseClient
    .from('polling_tables')
    .select('*')
    .order('table_number', { ascending: true });

  if (tablesError) throw new Error('Error leyendo polling_tables: ' + tablesError.message);
  if (!tables || tables.length === 0) throw new Error('No hay mesas registradas.');

  const { data: forms, error: formsError } = await supabaseClient
    .from('e14_forms')
    .select('*');

  if (formsError) throw new Error('Error leyendo e14_forms: ' + formsError.message);
  if (!forms || forms.length === 0) throw new Error('No hay formularios E-14.');

  const formsMap = {};
  for (const form of forms) { formsMap[form.table_id] = form; }

  const details = [];
  const fraudulentTables = [];

  for (const table of tables) {
    const tableNumber = table.table_number;
    const registeredVoters = table.registered_voters;
    const form = formsMap[tableNumber];

    if (!form) {
      details.push({ tableNumber, registeredVoters, totalVotes: 0, candidateA: 0, candidateB: 0, blankVotes: 0, nullVotes: 0, isFraud: false, overvoteCount: 0, status: 'SIN_FORMULARIO' });
      continue;
    }

    const candidateA = form.candidate_a_votes ?? 0;
    const candidateB = form.candidate_b_votes ?? 0;
    const blankVotes = form.blank_votes ?? 0;
    const nullVotes  = form.null_votes  ?? 0;
    const totalVotes = candidateA + candidateB + blankVotes + nullVotes;
    const isFraud    = totalVotes > registeredVoters;
    const overvoteCount = isFraud ? totalVotes - registeredVoters : 0;

    if (isFraud) fraudulentTables.push(tableNumber);

    details.push({ tableNumber, registeredVoters, totalVotes, candidateA, candidateB, blankVotes, nullVotes, isFraud, overvoteCount, status: isFraud ? 'FRAUDE_DETECTADO' : 'INTEGRO' });
  }

  return { fraudDetected: fraudulentTables.length > 0, fraudulentTables, details };
}
