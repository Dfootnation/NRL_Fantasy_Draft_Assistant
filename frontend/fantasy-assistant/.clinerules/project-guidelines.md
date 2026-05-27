# Fantasy Sports Assistant - Project Guidelines

## Technology Stack
- **Framework:** Next.js (App Router)
- **Language:** TypeScript
- **Styling:** Tailwind CSS

## Component Structure
- **File Naming:** Components should be named using PascalCase (e.g., `PlayerCard.tsx`).
- **Organization:**
  - Generic, reusable components go in `components/ui` (e.g., `Button.tsx`, `Input.tsx`).
  - Feature-specific components go in `components/features` (e.g., `components/features/rankings/RankingsTable.tsx`).
- **Props:** Define component props using a TypeScript interface named `[ComponentName]Props` (e.g., `PlayerCardProps`).

## Styling
- **Utility-First:** Prefer Tailwind CSS utility classes over custom CSS.
- **Theme:** Define custom colors, fonts, and other theme-related values in `tailwind.config.js`.
- **CSS Modules:** For complex, component-specific styles that can't be achieved with Tailwind, use CSS Modules.

## State Management
- **Local State:** Use the `useState` and `useReducer` hooks for component-level state.
- **Global State:** For simple global state, use React Context. For more complex scenarios, we will evaluate libraries like Zustand or Redux.

## API Integration
- **Data Fetching:** Use `fetch` or a library like `swr` for data fetching on the client-side. For server-side data fetching, use React Server Components.
- **API Routes:** API-related code should be organized in the `app/api` directory.
- **Error Handling:** Implement consistent error handling for all API requests, providing clear feedback to the user.
