-- Solo per un database creato con lo schema precedente. Eseguire una volta nel SQL Editor.
-- I dispositivi restano: la Device Key è il vecchio PIN.
BEGIN;
DROP FUNCTION auth_device(TEXT, TEXT, TEXT);

-- Login con MAC + Device Key e blocco anti brute-force (il MAC non è segreto: protegge la chiave).
CREATE FUNCTION auth_device(p_mac TEXT, p_key TEXT, p_ip TEXT) RETURNS JSONB
LANGUAGE plpgsql AS $$
DECLARE d devices;
BEGIN
    PERFORM pg_advisory_xact_lock(hashtext(p_mac));  -- niente tentativi paralleli
    DELETE FROM rate_hits WHERE at < NOW() - INTERVAL '1 day';
    IF (SELECT count(*) FROM rate_hits WHERE key = 'mac:' || p_mac AND at > NOW() - INTERVAL '1 hour') >= 10
       OR (SELECT count(*) FROM rate_hits WHERE key = 'ip:' || p_ip AND at > NOW() - INTERVAL '1 hour') >= 30 THEN
        RETURN jsonb_build_object('error', 'locked');
    END IF;
    SELECT * INTO d FROM devices WHERE virtual_mac = p_mac AND pin = p_key;  -- la colonna pin contiene la Device Key
    IF NOT FOUND THEN
        INSERT INTO rate_hits(key) VALUES ('mac:' || p_mac), ('ip:' || p_ip);
        RETURN jsonb_build_object('error', 'invalid');
    END IF;
    RETURN jsonb_build_object('device', to_jsonb(d) - 'pin' - 'device_id');
END $$;

REVOKE EXECUTE ON FUNCTION auth_device FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION auth_device TO service_role;
COMMIT;
NOTIFY pgrst, 'reload schema';
