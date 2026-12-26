-- Eseguire una volta nel SQL Editor di Supabase.
CREATE TABLE devices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    device_id VARCHAR(12) UNIQUE NOT NULL,
    pin VARCHAR(6) NOT NULL,
    virtual_mac VARCHAR(17) UNIQUE NOT NULL,
    platform VARCHAR(20) NOT NULL CHECK (platform IN ('android_mobile','android_tv','web')),
    status VARCHAR(20) NOT NULL DEFAULT 'trial' CHECK (status IN ('trial','active','expired')),
    trial_ends_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '7 days'),  -- durata prova: cambiare qui
    parental_pin VARCHAR(6) NOT NULL DEFAULT '0000',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE sources (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    device_uuid UUID NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    source_type VARCHAR(20) NOT NULL CHECK (source_type IN ('m3u','xtream','stalker')),
    m3u_url TEXT,
    epg_url TEXT,
    server_url TEXT,
    username TEXT,
    password TEXT,
    is_default BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX ON sources(device_uuid);

CREATE TABLE user_sync (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    device_uuid UUID NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    source_id UUID NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
    sync_type VARCHAR(20) NOT NULL CHECK (sync_type IN ('favorite','progress')),
    item_id TEXT NOT NULL,
    item_title TEXT,
    item_logo TEXT,
    category_type VARCHAR(20) CHECK (category_type IN ('live','vod','series')),
    progress_seconds INT NOT NULL DEFAULT 0,
    duration_seconds INT NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(device_uuid, source_id, sync_type, item_id)
);

-- Contatore per i limiti di richieste (in memoria non funziona su serverless).
CREATE TABLE rate_hits (key TEXT NOT NULL, at TIMESTAMPTZ NOT NULL DEFAULT NOW());
CREATE INDEX ON rate_hits(key, at);

-- RLS attivo senza policy: accede solo il backend con la service role key.
ALTER TABLE devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_sync ENABLE ROW LEVEL SECURITY;
ALTER TABLE rate_hits ENABLE ROW LEVEL SECURITY;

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

CREATE FUNCTION hit_limit(p_key TEXT, p_max INT) RETURNS BOOLEAN
LANGUAGE plpgsql AS $$
BEGIN
    PERFORM pg_advisory_xact_lock(hashtext(p_key));
    IF (SELECT count(*) FROM rate_hits WHERE key = p_key AND at > NOW() - INTERVAL '1 hour') >= p_max THEN
        RETURN false;
    END IF;
    INSERT INTO rate_hits(key) VALUES (p_key);
    RETURN true;
END $$;

REVOKE EXECUTE ON FUNCTION auth_device, hit_limit FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION auth_device, hit_limit TO service_role;
