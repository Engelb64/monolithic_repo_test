# Expense Management UI Onboarding

This guide serves as a starting point for becoming familiar with our technologies and practices specific to Expense Management UI. **You should expect to spend approximately one week going through the documentation and materials outlined below.** This upfront learning will enable you to leverage our technology choices to their fullest potential.

### Best Practices

Please familiarize yourself with our team best practices and style guide [outlined here](https://docs.center.sh/docs/category/best-practices).

For a general overview of our frontend and middleware, please refer to our [web](https://www.notion.so/Web-Application-Foundations-ae10e049bb934732a2f28bb09b555192?pvs=4) and [mobile](https://www.notion.so/Mobile-3b3fe694e3784d86908909811035f75f?pvs=4) RFC.

> [!NOTE]
> The information outlined in the RFC will eventually be made current and included in this doc site.

For a general cheat sheet on [web interface best practices](https://interfaces.rauno.me/), please see this excellent guide by [Rauno Freiberg](https://rauno.me/), staff Design Engineer at Vercel

### React.js

This guide assumes deep familiarity with React and its guiding principles. If you have not had experience using some of the newer React 18 & 19 features, please review the following documentation:

- [Server Components](https://react.dev/reference/rsc/server-components)
- [startTransition](https://react.dev/reference/react/startTransition)
- [useTransition](https://react.dev/reference/react/useTransition)
- [useDeferredValue](https://react.dev/reference/react/useDeferredValue)
- [cache()](https://react.dev/reference/react/cache)
- [Suspense](https://react.dev/reference/react/Suspense) (Newly for data loading)

### Next.js

On web we use [Next.js App Router](https://nextjs.org/docs) and React Server Components to help us achieve a fast and fluid user experience.

Please thoroughly familiarize yourself with all of the Next.js app router documentation, paying particular attention to the following sections:

- [Layouts and Pages](https://nextjs.org/docs/app/getting-started/layouts-and-pages) - Overview of creating layouts and nested routes
- [Routing Fundamentals](https://nextjs.org/docs/app/building-your-application/routing) - Overview of Next.js App Router
- [Rendering](https://nextjs.org/docs/app/building-your-application/rendering) - Critical for understanding React Server Components and Client Components
- [Next Image Component](https://nextjs.org/docs/app/building-your-application/optimizing/images) - Describes ways to optimize image loading
- [Next.js Caching](https://nextjs.org/docs/app/deep-dive/caching) - Important for understanding the four levels of possible Next.js caching
- [File-System Conventions](https://nextjs.org/docs/app/api-reference/file-conventions) - Overview of special files and their uses
- [Link Component](https://nextjs.org/docs/app/api-reference/components/link) - Understanding how prefetching routes works with `<Link />`
- [Functions](https://nextjs.org/docs/app/api-reference/functions) - Overview of available Next.js client and server functions

For a more hands on introduction, Vercel provides a [short and very well crafted tutorial](https://nextjs.org/learn/dashboard-app) on Next.js app router.

### Expo

On mobile we use the [expo](https://expo.dev) as a meta framework around React Native.

Please read through the [documentation outlined here](https://docs.expo.dev/get-started/introduction/), focusing more closely on the following sections:

- [Expo Router](https://docs.expo.dev/router/introduction/) - How Expo file based routing works
- [EAS Update](https://docs.expo.dev/eas-update/introduction/) - Understanding how branches, channels and updates work
- [Development Builds](https://docs.expo.dev/develop/development-builds/introduction/)

For a more hands on introduction, Expo provides a [short and very well crafted tutorial](https://docs.expo.dev/tutorial/introduction/).

### Data Fetching

We leverage [tRPC as our data fetching library](https://trpc.io/) on both web and mobile, which is a wrapper around [Tanstack Query](https://tanstack.com/query/latest/docs/framework/react/overview). Please thoroughly familiarize yourself with both the Tanstack and tRPC APIs before doing deeper dives into the below sections.

We strive to limit loaders in our application through a combination of intelligent [pre-fetching](https://tanstack.com/query/latest/docs/framework/react/guides/prefetching), a [stale-while-revalidate approach](https://web.dev/articles/stale-while-revalidate), and [optimistic cache updates](https://tanstack.com/query/v5/docs/framework/react/guides/optimistic-updates).

Please pay particular attention to the following sections, as they are critical for providing the best UX possible:

- [Request Waterfalls](https://tanstack.com/query/v5/docs/framework/react/guides/request-waterfalls)
- [Prefetching & Router Integration](https://tanstack.com/query/v5/docs/framework/react/guides/prefetching)
- [Server Rendering & Hydration](https://tanstack.com/query/v5/docs/framework/react/guides/ssr)
- [Advanced Server Rendering](https://tanstack.com/query/v5/docs/framework/react/guides/advanced-ssr)
- [Server Component Setup with tRPC](https://trpc.io/docs/client/react/server-components)

A common data fetching pattern is [prefetching data in server components](https://trpc.io/docs/client/react/server-components#using-your-api) in top level routes in order to hydrate client side cache. Routes with server components can be [prefetched imperatively and on Link hover](https://nextjs.org/docs/app/building-your-application/routing/linking-and-navigating#2-prefetching) to provide an instant routing experience with no data loading.

> [!TIP]
> It's important to understand the difference between [prefetching](https://nextjs.org/docs/app/building-your-application/routing/linking-and-navigating#2-prefetching) Next.js routes and [prefetching data](https://tanstack.com/query/v5/docs/framework/react/guides/prefetching) with Tanstack / tRPC. They are distinctly different concepts but play into each other.

### Server side data fetching recipes

Data prefetches in server components can be awaited (blocks navigation until data is ready) or not awaited (fires query off on the server and serializes promise for client to pick up). Both approaches are valid but need to be handled appropriately. For either approaches it's a good idea to begin prefetching the route prior to user navigation either in an event handler or via the `<Link />` component on hover.

#### Non-awaited prefetching

```tsx
// Server component as top level for /home
export const Home = () => {
  const { trpcServer, HydrateClient } = createHydrationHelpers();
  void trpcServer.hello.prefetch();

  // This route will be non-blocking if a user clicks on a `<Link href="/home" />
  // If this route has not completed prefetching prior to navigation, the user may
  // see a loading screen in `<ClientGreeting >` while data
  // finishes loading.

  // Possible ways to prefetch the route include using the <Link /> component's
  // prefetching options as needed (Best)
  // or using `router.prefetch("/home")

  return (
    <HydrateClient>
      <Text>Home</Text>
      <ClientGreeting />
    </HydrateClient>
  );
};
```

#### Awaited prefetching

```tsx
// Server component as top level for /home
export const Home = () => {
  const { trpcServer, HydrateClient } = createHydrationHelpers();
  await trpcServer.hello.prefetch();

  // This route will be blocking if a user clicks on a `<Link href="/home" />
  // This means that the user will be stuck on the preceding screen until
  // `trpcServer.hello.prefetch` is completed
  // To handle loading states you must either create a `loading.tsx`
  // file or use `useLinkStatus()` to show a pending state

  // Possible ways to prefetch the route include using the <Link /> component's
  // prefetching options as needed (Best)
  // or using `router.prefetch("/home")

  return (
    <HydrateClient>
      <Text>Home</Text>
      <ClientGreeting />
    </HydrateClient>
  );
};
```

### Client side data fetching recipes

**It's also possible to prefetch data on the client side using either:**

[ensureData](https://tanstack.com/query/v5/docs/reference/QueryClient#queryclientensurequerydata)
A utility function that guarantees data is available before rendering. It works by checking if query data exists first, and if not, it triggers the data fetch and waits for completion. By default this does not care how old the cached data is.

-- or --

[prefetch & usePrefetch](https://tanstack.com/query/v5/docs/framework/react/guides/prefetching)
A utility function and hook that prefetches data if it does not exist _and_ the existing data is not older than the allowed stale time.

**staleTime**
Indicates the acceptable time limit before a query revalidates stale data in the background. A loading state is not shown to a user when data is being refreshed. This can be set globally and overwritten on a per query basis.

**gcTime**
Indicates the time before the cache is completely cleared. If query data is older than gcTime (garbage collection time), a loading state _will_ be shown to a user.

## Animations

We incorporate tasteful and subtle animations wherever possible to provide a fluid UX. Please familiarize yourself with the documentation for the following libraries:

### Web

**Framer Motion**

- [Documentation](https://motion.dev/docs/react-quick-start)
- [Courses](https://motion.dev/docs/react-courses)

## Styling

We use [Tailwind CSS](https://v3.tailwindcss.com/).
