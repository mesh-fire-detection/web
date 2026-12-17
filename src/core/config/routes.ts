/**
 * Single source of truth for the site map.
 *
 * Every other route type is derived from `APP_ROUTES`: the pathname union,
 * the id union, and the page map in `@components/app/AppEntry` all follow.
 * Header primary nav is `navRoutes()` — never a hand-maintained duplicate.
 */

type RouteShape = {
    readonly id: string
    readonly path: `/${string}`
    readonly label: string
    /** A shorter name for the header, when `label` is too long there. */
    readonly navLabel?: string
    /** In the header nav: always, never, or only for someone signed in. */
    readonly nav: boolean | 'signed_in'
    /** Holds a live node connection, so links open it beside the current page. */
    readonly newTab?: boolean
    /** Only useful to a signed-in person, so it stays out of the sitemap. */
    readonly unlisted?: boolean
    /** Renders on its own, without the site header and footer. */
    readonly bare?: boolean
}

export const APP_ROUTES = [
    { id: 'design', path: '/design', label: 'UI Kit', nav: false },
    { id: 'home', path: '/', label: 'Home', nav: false },
    // Header order is table order: Map, Nodes (members), Connect, About (web#29).
    // Build is the header's Build a Node button, so it is not a link as well.
    { id: 'map', path: '/map', label: 'Map', nav: true },
    { id: 'nodes', path: '/nodes', label: 'Nodes', nav: 'signed_in', unlisted: true },
    { id: 'build', path: '/build', label: 'Build', nav: false },
    {
        id: 'connect',
        path: '/connect',
        label: 'Connect a Node',
        navLabel: 'Connect',
        nav: true,
    },
    { id: 'firmware', path: '/firmware', label: 'Firmware', nav: false },
    {
        id: 'satellite',
        path: '/satellite',
        label: 'Satellite Receiver',
        nav: false,
        newTab: true,
    },
    // Reference pages: linked from the footer, not the header (web#12).
    { id: 'coverage', path: '/coverage', label: 'Coverage', nav: false },
    { id: 'open_problems', path: '/open-problems', label: 'Open Problems', nav: false },
    { id: 'about', path: '/about', label: 'About', nav: true },
    { id: 'blog', path: '/blog', label: 'Blog', nav: false },
    { id: 'blog_post', path: '/blog/:slug', label: 'Blog post', nav: false },
    { id: 'privacy', path: '/privacy', label: 'Privacy', nav: false },
    { id: 'terms', path: '/terms', label: 'Terms', nav: false },
    { id: 'sign_in', path: '/sign-in', label: 'Sign in', nav: false, unlisted: true },
    { id: 'join', path: '/join', label: 'Become a member', nav: false },
    {
        id: 'subscribe_confirm',
        path: '/subscribe/confirm',
        label: 'Confirm your updates',
        nav: false,
        unlisted: true,
    },
    { id: 'account', path: '/account', label: 'Account', nav: false, unlisted: true },
    { id: 'node', path: '/nodes/:id', label: 'Node', nav: false, unlisted: true },
    // Sample pages, apart from the site: no header, footer or sitemap entry.
    {
        id: 'enclosure',
        path: '/assemble',
        label: 'Assemble',
        nav: false,
        unlisted: true,
        bare: true,
    },
    { id: 'parts', path: '/parts', label: 'Parts', nav: false, unlisted: true, bare: true },
] as const satisfies readonly RouteShape[]

type RouteDefinition = (typeof APP_ROUTES)[number]
export type RouteId = RouteDefinition['id']

/** The header's links, in route-table order: members also get the pages behind the session (web#13). */
export function navRoutes(signedIn: boolean): readonly RouteDefinition[] {
    return APP_ROUTES.filter(
        (route) => route.nav === true || (signedIn && route.nav === 'signed_in')
    )
}

/** What the header calls a route: its short name when it has one. */
export function navLabel(route: RouteDefinition): string {
    return 'navLabel' in route ? route.navLabel : route.label
}

/** Whether an in-app link target is a route marked `newTab`; hash and query are ignored. */
export function opensInNewTab(to: string): boolean {
    const [path] = to.split(/[?#]/u, 1)
    return APP_ROUTES.some((route) => 'newTab' in route && route.path === path)
}
