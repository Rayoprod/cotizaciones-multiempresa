/**
 * Tarea diaria de Vercel (vercel.json → crons): mantiene activo el proyecto de
 * Supabase, que en el plan gratuito se pausa tras unos 7 días sin actividad.
 *
 * Llama a latido(), que anota el día en la tabla latidos (consulta y escritura
 * reales). La revisión: select * from latidos order by dia desc;
 *
 * Variables de entorno: SUPABASE_URL y SUPABASE_ANON_KEY (las mismas de
 * consulta-documento). Opcional: CRON_SECRET; si está, Vercel la envía en cada
 * ejecución y la función rechaza las llamadas que no la traigan.
 */

function autorizada(req: any): boolean {
  const secreto = process.env['CRON_SECRET'];
  if (secreto) return req.headers['authorization'] === `Bearer ${secreto}`;
  // Sin secreto configurado, solo el cron de Vercel (no es un dato sensible:
  // lo peor que hace un tercero es anotar un latido más).
  return String(req.headers['user-agent'] || '').startsWith('vercel-cron/');
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'GET') {
    return res.status(405).json({ message: 'Método no permitido' });
  }
  if (!autorizada(req)) {
    return res.status(401).json({ message: 'Solo para la tarea diaria.' });
  }

  const url = process.env['SUPABASE_URL'];
  const anonKey = process.env['SUPABASE_ANON_KEY'];
  if (!url || !anonKey) {
    console.error('Faltan SUPABASE_URL o SUPABASE_ANON_KEY en Vercel.');
    return res.status(500).json({ message: 'Falta configuración.' });
  }

  try {
    const r = await fetch(`${url}/rest/v1/rpc/latido`, {
      method: 'POST',
      headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}`, 'Content-Type': 'application/json' },
      body: '{}'
    });
    const cuerpo = await r.json().catch(() => null);
    if (!r.ok) {
      console.error('latido() respondió', r.status, cuerpo);
      return res.status(502).json({ message: 'Supabase no respondió bien.', status: r.status });
    }
    console.log('Latido', cuerpo);
    return res.status(200).json(cuerpo);
  } catch (e: any) {
    console.error('No se pudo llamar a Supabase:', e?.message || e);
    return res.status(502).json({ message: 'No se pudo conectar con Supabase.' });
  }
}
