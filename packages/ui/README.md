# @core/ui

Center's Design System UI.

## Usage

Changes made to the `tailwind.config.ts` file will automatically trigger regeneration of the `tailwind.css` file when you start the front end `apps/rte`. This ensures that your styles are always up to date without manual intervention.

```tsx
import { Text } from "@core/ui";

const App = () => {
  return (
    <div>
      <Text variant="h1" weight="bold" color="primary-500">
        Heading
      </Text>
    </div>
  );
};
```

### Storybook

_Running Storybook_

- `pnpm storybook`
- navigate to `http://localhost:6006/`
