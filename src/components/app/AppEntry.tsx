import { Suspense, lazy, type ComponentType } from 'react'
import { Route, Routes, matchPath, useLocation } from 'react-router-dom'

import { ErrorBoundary } from '@components/app/ErrorBoundary'
import { useNavMenu } from '@components/app/NavMenuProvider'
import { Footer } from '@components/layout/Footer'
import { Header } from '@components/layout/Header'
import { HomePage } from '@components/pages/Home'
import { NotFoundPage } from '@components/pages/site/NotFound'
import { SkipLink } from '@components/shared/widgets/Action'
import { APP_ROUTES, type RouteId } from '@core/config/routes'

/**
 * Pages other than Home load on first visit, so the first screen does not wait
 * for every page's code. Home and Not found stay in the main chunk.
 */
const page = <K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K) =>
    lazy(async () => {
        const module = await load()
        return { default: module[name] }
    })

/**
 * Exhaustive by construction: `Record<RouteId, …>` fails to type-check until a
 * route added to `APP_ROUTES` has a page here.
 */
const PAGES: Record<RouteId, ComponentType> = {
    design: page(() => import('@components/pages/site/design/Design'), 'DesignPage'),
    home: HomePage,
    map: page(() => import('@components/pages/Map'), 'MapPage'),
    build: page(() => import('@components/pages/build/Build'), 'BuildPage'),
    coverage: page(() => import('@components/pages/coverage/Coverage'), 'CoveragePage'),
    open_problems: page(
        () => import('@components/pages/problems/OpenProblems'),
        'OpenProblemsPage'
    ),
    about: page(() => import('@components/pages/site/About'), 'AboutPage'),
    blog: page(() => import('@components/pages/blog/Blog'), 'BlogPage'),
    blog_post: page(() => import('@components/pages/blog/BlogPost'), 'BlogPostPage'),
    privacy: page(() => import('@components/pages/site/Legal'), 'PrivacyPage'),
    terms: page(() => import('@components/pages/site/Legal'), 'TermsPage'),
    connect: page(() => import('@components/pages/build/nearby/NearbyNodes'), 'NearbyNodesPage'),
    firmware: page(() => import('@components/pages/build/Firmware'), 'FirmwarePage'),
    satellite: page(() => import('@components/pages/build/satellite/Satellite'), 'SatellitePage'),
    sign_in: page(() => import('@components/pages/site/account/SignIn'), 'SignInPage'),
    join: page(() => import('@components/pages/site/account/Join'), 'JoinPage'),
    subscribe_confirm: page(
        () => import('@components/pages/site/account/SubscribeConfirm'),
        'SubscribeConfirmPage'
    ),
    account: page(() => import('@components/pages/site/account/Account'), 'AccountPage'),
    nodes: page(() => import('@components/pages/nodes/Nodes'), 'NodesPage'),
    node: page(() => import('@components/pages/nodes/NodeView'), 'NodePage'),
    enclosure: page(() => import('@components/pages/build/enclosure/Enclosure'), 'EnclosurePage'),
    parts: page(() => import('@components/pages/build/enclosure/Parts'), 'PartsPage'),
}

/** Routes that render on their own, outside the header and footer. */
const BARE_ROUTES = APP_ROUTES.filter((route) => 'bare' in route)

const AppEntry = () => {
    const { open } = useNavMenu()

    return (
        <>
            <div inert={open ? true : undefined}>
                <SkipLink to='#main'>Skip to content</SkipLink>
            </div>
            <Header />
            <div inert={open ? true : undefined}>
                <Suspense fallback={<main id='main' aria-busy='true' />}>
                    <Routes>
                        {APP_ROUTES.map((route) => {
                            const Page = PAGES[route.id]
                            return <Route key={route.id} element={<Page />} path={route.path} />
                        })}
                        <Route element={<NotFoundPage />} path='*' />
                    </Routes>
                </Suspense>
                <Footer />
            </div>
        </>
    )
}

export const App = () => {
    const { pathname } = useLocation()
    const bare = BARE_ROUTES.find((route) => matchPath(route.path, pathname))

    if (bare) {
        const Page = PAGES[bare.id]
        return (
            <ErrorBoundary mode='landmark'>
                <Suspense fallback={<main id='main' aria-busy='true' />}>
                    <Page />
                </Suspense>
            </ErrorBoundary>
        )
    }

    return (
        <ErrorBoundary mode='landmark'>
            <AppEntry />
        </ErrorBoundary>
    )
}
