const { Auditoria } = require('../models');

const createAudit = async ({ actor, accion, entidad, entidad_id, detalle }) => {
    const usuario_id = actor?.id ?? null;

    return Auditoria.create({
        usuario_id,
        accion,
        entidad,
        entidad_id,
        detalle,
    });
};

module.exports = {
    createAudit,
};
