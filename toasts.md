# Toast Implementation Guide

Using [goey-toast](https://goey-toast.vercel.app/) for notifications across all apps.

## Installation

```bash
pnpm add goey-toast
```

## Setup

Add to each app's root layout:

### apps/web/app/layout.tsx

```tsx
import { Toaster } from "goey-toast";

export default function RootLayout({ children }) {
  return (
    <html>
      <body>
        {children}
        <Toaster position="bottom-right" />
      </body>
    </html>
  );
}
```

Repeat for:

- `apps/admin/app/layout.tsx`
- `apps/app/app/layout.tsx`

## Usage Pattern

```tsx
import { toast } from "goey-toast";

// Success
toast.success("Instance created successfully");

// Error
toast.error("Failed to create instance");

// Loading
toast.loading("Creating instance...");
```

---

## Files Needing Toasts (Grouped by App)

### APPS/WEB

#### lib/api.ts

Core API module with 59 fetch calls. Wrap mutations with toasts:

| Lines | Method              | Toast Type    |
| ----- | ------------------- | ------------- |
| 160   | `createInstance()`  | Success/Error |
| 190   | `stopInstance()`    | Success/Error |
| 205   | `restartInstance()` | Success/Error |
| 255   | `deleteInstance()`  | Success/Error |
| 429   | `verifyDeposit()`   | Success/Error |
| 478   | `purchaseCredits()` | Success/Error |

#### app/dashboard/create/page.tsx

| Lines   | Action                               | Toast Type    |
| ------- | ------------------------------------ | ------------- |
| 191-227 | `handleSubmit()` - Instance creation | Success/Error |

#### app/dashboard/instances/page.tsx

| Lines   | Action              | Toast Type    |
| ------- | ------------------- | ------------- |
| 116-139 | `stopInstance()`    | Success/Error |
| 142-166 | `restartInstance()` | Success/Error |
| 168-195 | `deleteInstance()`  | Success/Error |

#### app/dashboard/instances/[id]/page.tsx

| Lines   | Action                     | Toast Type    |
| ------- | -------------------------- | ------------- |
| 99-156  | Start/stop/restart actions | Success/Error |
| 171-260 | Config changes             | Success/Error |

#### app/dashboard/credits/page.tsx

| Lines | Action              | Toast Type             |
| ----- | ------------------- | ---------------------- |
| 61-81 | `purchasePackage()` | Success/Error          |
| 47-59 | `validateCoupon()`  | Success (valid coupon) |

#### app/dashboard/deposit/page.tsx

| Lines | Action                     | Toast Type    |
| ----- | -------------------------- | ------------- |
| -     | Verify deposit transaction | Success/Error |

#### app/dashboard/files/page.tsx

| Lines   | Action                          | Toast Type    |
| ------- | ------------------------------- | ------------- |
| 81-131  | File operations (create/delete) | Success/Error |
| 247-255 | Save file                       | Success/Error |

#### app/dashboard/chat/page.tsx

| Lines  | Action                   | Toast Type |
| ------ | ------------------------ | ---------- |
| 77-118 | WebSocket/gateway errors | Error only |

#### components/ModelSelector.tsx

| Lines   | Action       | Toast Type    |
| ------- | ------------ | ------------- |
| 132-139 | Model change | Success/Error |

---

### APPS/ADMIN

#### app/admin/instances/page.tsx

| Lines   | Action                    | Toast Type    |
| ------- | ------------------------- | ------------- |
| 55-80   | `stopInstance()`          | Success/Error |
| 82-105  | `confirmDeleteInstance()` | Success/Error |
| 107-124 | `restartInstance()`       | Success/Error |

#### app/admin/providers/page.tsx

| Lines    | Action                           | Toast Type    |
| -------- | -------------------------------- | ------------- |
| 96-187   | `saveProvider()` (create/update) | Success/Error |
| 189-215  | `deleteProvider()`               | Success/Error |
| 217-230  | `toggleEnabled()`                | Success/Error |
| 232-250+ | `restartAgent()`                 | Success/Error |

#### app/admin/settings/page.tsx

| Lines   | Action      | Toast Type    |
| ------- | ----------- | ------------- |
| 112-128 | `saveAll()` | Success/Error |

#### app/admin/channels/page.tsx

| Lines   | Action            | Toast Type    |
| ------- | ----------------- | ------------- |
| 401-435 | `deleteChannel()` | Success/Error |
| -       | Add/Edit channel  | Success/Error |

#### app/admin/ai-providers/page.tsx

| Lines   | Action               | Toast Type    |
| ------- | -------------------- | ------------- |
| 401-438 | `deleteAiProvider()` | Success/Error |
| -       | Add/Edit provider    | Success/Error |

#### app/admin/credits/page.tsx

| Lines   | Action             | Toast Type    |
| ------- | ------------------ | ------------- |
| 99-115  | Save settings      | Success/Error |
| 123-165 | Package management | Success/Error |

#### components/CreateInstanceModal.tsx

| Lines   | Action           | Toast Type    |
| ------- | ---------------- | ------------- |
| 101-144 | `handleCreate()` | Success/Error |

#### components/ProvisioningModal.tsx

| Lines   | Action                | Toast Type    |
| ------- | --------------------- | ------------- |
| 109-155 | `startProvisioning()` | Success/Error |

---

### APPS/APP

#### lib/api.ts

| Lines | Method              | Toast Type    |
| ----- | ------------------- | ------------- |
| 98    | `createInstance()`  | Success/Error |
| 117   | `stopInstance()`    | Success/Error |
| 176   | `verifyDeposit()`   | Success/Error |
| 220   | `purchaseCredits()` | Success/Error |

#### app/dashboard/create/page.tsx

| Lines   | Action                               | Toast Type    |
| ------- | ------------------------------------ | ------------- |
| 118-137 | `handleSubmit()` - Instance creation | Success/Error |

#### app/dashboard/page.tsx

| Lines  | Action           | Toast Type    |
| ------ | ---------------- | ------------- |
| 89-112 | Instance actions | Success/Error |

#### app/dashboard/credits/page.tsx

| Lines | Action              | Toast Type    |
| ----- | ------------------- | ------------- |
| 47-57 | `validateCoupon()`  | Success/Error |
| 59-77 | `purchasePackage()` | Success/Error |

#### app/dashboard/deposit/page.tsx

| Lines | Action                                  | Toast Type    |
| ----- | --------------------------------------- | ------------- |
| 59-84 | `handleVerify()` - Deposit verification | Success/Error |

#### app/dashboard/instances/[id]/page.tsx

| Lines | Action           | Toast Type    |
| ----- | ---------------- | ------------- |
| 39-66 | Instance actions | Success/Error |

---

## Priority Order

1. **High Priority**: All mutations
   - Create/update/delete instances
   - Purchase credits
   - Verify deposits
   - Save settings

2. **Medium Priority**: Validation operations
   - Validate coupon
   - Model changes
   - Toggle states

3. **Low Priority**: Data loading errors
   - Keep existing inline error displays for forms
   - Use toasts for unexpected/background errors

## Implementation Notes

- Replace inline error divs with toasts for action results
- Keep inline validation errors for form fields (e.g., "Email is required")
- Use `toast.loading()` for long operations like instance creation
- Dismiss loading toast and show success/error on completion
