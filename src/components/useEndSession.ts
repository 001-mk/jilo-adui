import { useCallback } from "react";
import { useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { LOAD_AUTH_DATAS } from "../redux/auth.slice";
import { isPortalKey, lastPortal } from "../config/portals";

/**
 * Forget the signed-in user and every cached response, then return to the sign-in page.
 * Used by sign-out, sign-out-everywhere and session expiry so the next account on this browser starts clean.
 */
export function useEndSession() {
  const dispatch = useDispatch(); const client = useQueryClient(); const navigate = useNavigate();
  return useCallback((portalKey?: string | null) => {
    dispatch(LOAD_AUTH_DATAS({}));
    client.clear();
    const key = portalKey ?? lastPortal();
    navigate(isPortalKey(key ?? undefined) ? `/login/${key}` : "/", { replace: true });
  }, [client, dispatch, navigate]);
}
