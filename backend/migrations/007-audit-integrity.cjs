const { DataTypes: D } = require("sequelize");
module.exports = {
  async up({ context: q }) {
    await q.addColumn("audit_outbox", "event_hash", { type: D.STRING(64) });
    await q.addColumn("audit_outbox", "event_signature", {
      type: D.STRING(64),
    });
    await q.sequelize
      .query(`CREATE FUNCTION protect_medical_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF TG_OP IN ('DELETE','TRUNCATE') THEN RAISE EXCEPTION 'AUDIT_APPEND_ONLY'; END IF;
 IF ROW(NEW.id,NEW.actor_id,NEW.record_id,NEW.action,NEW.outcome,NEW.context,NEW.created_at) IS DISTINCT FROM ROW(OLD.id,OLD.actor_id,OLD.record_id,OLD.action,OLD.outcome,OLD.context,OLD.created_at) THEN RAISE EXCEPTION 'AUDIT_APPEND_ONLY'; END IF;
 IF OLD.event_hash IS NOT NULL AND ROW(NEW.event_hash,NEW.event_signature) IS DISTINCT FROM ROW(OLD.event_hash,OLD.event_signature) THEN RAISE EXCEPTION 'AUDIT_SIGNATURE_IMMUTABLE'; END IF;
 RETURN NEW; END $$;
 CREATE TRIGGER medical_audit_immutable BEFORE UPDATE OR DELETE ON audit_outbox FOR EACH ROW EXECUTE FUNCTION protect_medical_audit();
 CREATE TRIGGER medical_audit_no_truncate BEFORE TRUNCATE ON audit_outbox FOR EACH STATEMENT EXECUTE FUNCTION protect_medical_audit();`);
  },
  async down() {
    throw new Error("Destructive rollback disabled.");
  },
};
