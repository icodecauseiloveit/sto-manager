/** Lo mínimo que necesita la verificación de salud; permite probarla sin una base real. */
export interface Queryable {
  query(sql: string): Promise<unknown>;
}

/** Indica si la base de datos responde. Nunca lanza: un fallo es simplemente "no disponible". */
export async function isDatabaseReachable(db: Queryable): Promise<boolean> {
  try {
    await db.query('select 1');
    return true;
  } catch {
    return false;
  }
}
