import { parse } from 'libpg-query'

// Limit unattended upgrades to extensions of Pilar's schema. The previous
// Worker still serves traffic during the migration and on a failed deploy.
function inPilar(name) {
  return name?.length === 2 && name[0]?.String?.sval === 'pilar'
}

function additiveColumn({ AlterTableCmd: cmd }) {
  const column = cmd?.def?.ColumnDef
  if (cmd?.subtype !== 'AT_AddColumn' || !column || cmd.missing_ok) return false
  // Serial implicitly builds a sequence and rewrites existing rows.
  const type = column.typeName.names.at(-1)?.String?.sval
  if (/^(smallserial|bigserial|serial[248]?)$/i.test(type)) return false
  const constraints = (column.constraints ?? []).map((item) => item.Constraint)
  const value = constraints.find((c) => c.contype === 'CONSTR_DEFAULT')?.raw_expr?.A_Const
  return constraints.every((c) => {
    if (c.contype === 'CONSTR_NULL') return true
    if (c.contype === 'CONSTR_DEFAULT') return !!value
    return c.contype === 'CONSTR_NOTNULL' && value && !value.isnull
  })
}

function additive(stmt) {
  const table = stmt.CreateStmt
  if (table) return table.relation.schemaname === 'pilar' && !table.if_not_exists && !table.inhRelations
  const alter = stmt.AlterTableStmt
  if (alter)
    return (
      alter.relation.schemaname === 'pilar' &&
      alter.objtype === 'OBJECT_TABLE' &&
      !alter.missing_ok &&
      alter.cmds.every(additiveColumn)
    )
  const index = stmt.IndexStmt
  if (index)
    return index.relation.schemaname === 'pilar' && !index.unique && !index.concurrent && !index.if_not_exists
  if (stmt.CreateEnumStmt) return inPilar(stmt.CreateEnumStmt.typeName)
  const fn = stmt.CreateFunctionStmt
  if (fn)
    return (
      inPilar(fn.funcname) &&
      !fn.is_procedure &&
      !fn.replace &&
      !fn.options?.some(({ DefElem: o }) => o.defname === 'security' && o.arg?.Boolean?.boolval)
    )
  const revoke = stmt.GrantStmt
  return (
    revoke &&
    !revoke.is_grant &&
    revoke.behavior === 'DROP_RESTRICT' &&
    revoke.grantees?.every((g) => g.RoleSpec?.roletype === 'ROLESPEC_PUBLIC') &&
    revoke.objects?.every((o) => o.RangeVar?.schemaname === 'pilar' || inPilar(o.ObjectWithArgs?.objname))
  )
}

export async function checkAutomaticMigration(sql) {
  // Parse complete PostgreSQL statements, including comments and dollar-quoted bodies.
  // Reject transaction control and unsupported SQL before executing any file in the batch.
  const { stmts } = await parse(sql)
  if (!stmts?.length || !stmts.every(({ stmt }) => additive(stmt)))
    throw new Error('Migration requires review')
}
