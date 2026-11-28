const prisma = require('../config/prisma');

/**
 * Persist an audit log entry.
 * Uses the provided transaction client when inside prisma.$transaction so the
 * audit record participates in the transaction; outside a transaction, errors
 * are logged rather than breaking the primary request.
 */
const logAudit = async (
  { actorId = null, action, entity, entityId, meta = undefined },
  tx = prisma
) => {
  try {
    return await tx.auditLog.create({
      data: {
        actorId,
        action,
        entity,
        entityId: String(entityId),
        meta: meta === undefined ? undefined : meta,
      },
    });
  } catch (error) {
    if (tx !== prisma) {
      throw error;
    }
    console.error('[audit] Failed to persist audit log:', error.message);
    return null;
  }
};

module.exports = { logAudit };
