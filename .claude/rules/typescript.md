# Rule: TypeScript files

When editing `.ts` or `.tsx` files in `packages/` or `shared/`:

- Use ESM syntax only: `import/export`, never `require()` or `module.exports`
- All functions must have explicit return types
- Use TypeScript strict mode: no `any`, no `@ts-ignore` without explanation
- Prefer `interface` over `type` for object shapes
- Use Zod for runtime validation at system boundaries (user input, external API)
- Error handling: use custom error classes extending `Error`, never throw raw strings
- File naming: kebab-case (e.g., `episodic-memory.ts`, not `episodicMemory.ts`)
