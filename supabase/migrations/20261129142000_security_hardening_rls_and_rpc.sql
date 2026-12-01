-- ==============================================================================
-- Migration: 20261129142000_security_hardening_rls_and_rpc.sql
-- Hardening de segurança:
-- 1. Restringe EXECUTE de public.process_pending_campaigns() apenas a service_role
--    e valida autorização dentro da função SECURITY DEFINER.
-- 2. Substitui checks de e-mail em JWT nas policies RLS de public.campaigns,
--    storage.objects (bucket campaign-banners) e public.home_banners por public.is_admin().
-- ==============================================================================

-- 1. Hardening da RPC public.process_pending_campaigns()
CREATE OR REPLACE FUNCTION public.process_pending_campaigns()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_campaign record;
  v_count integer := 0;
  v_edge_url text;
  v_service_key text;
BEGIN
  -- Garante que apenas service_role ou execução interna (pg_cron / postgres) possa rodar
  IF COALESCE(current_setting('request.jwt.claim.role', true), '') <> 'service_role'
     AND SESSION_USER NOT IN ('postgres', 'supabase_admin') THEN
    RAISE EXCEPTION 'Not authorized to execute process_pending_campaigns'
      USING ERRCODE = '42501';
  END IF;

  -- Seleciona campanhas vencidas com lock atômico para evitar concorrência dupla
  FOR v_campaign IN
    SELECT id
    FROM public.campaigns
    WHERE status = 'scheduled'
      AND scheduled_for <= now()
    ORDER BY scheduled_for ASC
    FOR UPDATE SKIP LOCKED
  LOOP
    -- Atualiza status atomicamente para 'processing'
    UPDATE public.campaigns
    SET
      status = 'processing',
      updated_at = now()
    WHERE id = v_campaign.id;

    v_count := v_count + 1;

    -- Disparo assíncrono para a Edge Function via pg_net (se disponível)
    BEGIN
      IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_net') THEN
        v_edge_url := current_setting('app.settings.edge_function_url', true);
        v_service_key := current_setting('app.settings.service_role_key', true);

        IF v_edge_url IS NOT NULL AND v_edge_url <> '' THEN
          PERFORM net.http_post(
            url := v_edge_url || '/dispatch-campaign-push',
            headers := jsonb_build_object(
              'Content-Type', 'application/json',
              'Authorization', 'Bearer ' || COALESCE(v_service_key, '')
            ),
            body := jsonb_build_object('campaignId', v_campaign.id)
          );
        END IF;
      END IF;
    EXCEPTION WHEN OTHERS THEN
      -- Se pg_net falhar, a Edge Function pode ser engatilhada por fallback ou cron externo
      RAISE NOTICE 'pg_net dispatch failed for campaign %: %', v_campaign.id, SQLERRM;
    END;
  END LOOP;

  RETURN jsonb_build_object(
    'success', true,
    'processed_count', v_count,
    'timestamp', now()
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.process_pending_campaigns() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.process_pending_campaigns() TO service_role;

-- 2. Substituição das policies RLS em public.campaigns para usar public.is_admin()
DROP POLICY IF EXISTS "Admins can view campaigns" ON public.campaigns;
CREATE POLICY "Admins can view campaigns"
ON public.campaigns FOR SELECT TO authenticated
USING (public.is_admin());

DROP POLICY IF EXISTS "Admins can insert campaigns" ON public.campaigns;
CREATE POLICY "Admins can insert campaigns"
ON public.campaigns FOR INSERT TO authenticated
WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can update campaigns" ON public.campaigns;
CREATE POLICY "Admins can update campaigns"
ON public.campaigns FOR UPDATE TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can delete campaigns" ON public.campaigns;
CREATE POLICY "Admins can delete campaigns"
ON public.campaigns FOR DELETE TO authenticated
USING (public.is_admin());

-- 3. Substituição da policy RLS de upload em storage.objects (bucket campaign-banners)
DROP POLICY IF EXISTS "Admins can upload campaign-banners" ON storage.objects;
CREATE POLICY "Admins can upload campaign-banners"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'campaign-banners'
  AND public.is_admin()
);

-- 4. Substituição da policy RLS de gerenciamento em public.home_banners
DROP POLICY IF EXISTS "Admins can manage home_banners" ON public.home_banners;
CREATE POLICY "Admins can manage home_banners"
ON public.home_banners FOR ALL TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());
