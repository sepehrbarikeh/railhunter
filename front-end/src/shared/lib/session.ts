import { mutate } from "swr";
/** Drop every SWR cache entry (call on login/logout so one user never sees another's cached data). */
export const clearSession = () => mutate(() => true, undefined, { revalidate: false });
