/** next/navigation for the page tests: no address, nowhere to go. */
export const useSearchParams = () => new URLSearchParams();
export const useRouter = () => ({ push() {}, replace() {}, refresh() {}, back() {} });
export const usePathname = () => "/";
export const useParams = () => ({});
