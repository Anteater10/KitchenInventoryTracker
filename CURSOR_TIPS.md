# Cursor Tips for Beginners 🚀

Welcome to Cursor! Here are some helpful tips to get you started.

## What is Cursor?

Cursor is an AI-powered code editor built on VS Code. It helps you write code faster with AI assistance.

## Key Features & Tips

### 1. **Chat with AI** (Cmd+L / Ctrl+L)
- Ask questions about your codebase
- Request code changes
- Get explanations of complex code
- The AI understands your entire project context

### 2. **Inline Edits** (Cmd+K / Ctrl+K)
- Select code and press Cmd+K
- Describe what you want to change
- AI edits the code directly

### 3. **Composer Mode** (Cmd+I / Ctrl+I)
- Multi-file editing
- Great for refactoring across files
- Use when you need to change multiple files at once

### 4. **Codebase Search**
- The AI can search your entire codebase semantically
- Ask: "How does authentication work?" or "Where is X handled?"
- It understands context, not just keywords

### 5. **File Reading**
- The AI can read any file in your project
- Mention file paths in your requests
- It automatically reads relevant files when needed

## Best Practices

### ✅ Do:
- **Be specific**: "Add a function to validate email addresses" is better than "add validation"
- **Provide context**: Mention relevant files or functions
- **Review changes**: Always review AI-generated code before committing
- **Use natural language**: Ask questions like you're talking to a colleague

### ❌ Don't:
- Don't assume the AI knows your entire codebase instantly (it reads files as needed)
- Don't skip testing AI-generated code
- Don't blindly accept all suggestions

## Example Workflows

### Adding a New Feature
1. Describe what you want: "Add user authentication with JWT tokens"
2. AI will read relevant files and create the implementation
3. Review and test the code
4. Ask follow-up questions if needed

### Debugging
1. Describe the problem: "The login button doesn't work"
2. Share error messages or logs
3. AI will analyze and suggest fixes

### Refactoring
1. Use Composer mode (Cmd+I)
2. Describe the refactor: "Extract all API calls into a separate service file"
3. AI will make changes across multiple files

## Keyboard Shortcuts

- **Cmd+L** (Mac) / **Ctrl+L** (Windows): Open chat
- **Cmd+K** (Mac) / **Ctrl+K** (Windows): Inline edit
- **Cmd+I** (Mac) / **Ctrl+I** (Windows): Composer mode
- **Cmd+Shift+L** (Mac) / **Ctrl+Shift+L** (Windows): Chat with selected code

## Tips for This Project

### Project Structure
- `backend/`: FastAPI Python backend
- `mobile/`: React Native mobile app
- The AI understands both codebases

### Common Tasks
- **Add API endpoint**: Describe it in chat, AI will add to `main.py`
- **Update mobile UI**: Mention the component file, AI will modify it
- **Fix bugs**: Share the error, AI will find and fix it

### Working with Dependencies
- When adding packages, mention them: "Add axios to the mobile app"
- AI will update `package.json` or `requirements.txt` automatically

## Getting Help

- **Ask questions**: "How does this work?" or "Explain this code"
- **Request examples**: "Show me how to add a new endpoint"
- **Get documentation**: "Document this function"

## Pro Tips

1. **Use @ mentions**: Reference files with `@filename.py` in chat
2. **Be iterative**: Start with a simple request, then refine
3. **Review diffs**: Always check what changed before accepting
4. **Test thoroughly**: AI code works but may need tweaking for your use case

## Example Prompts

- ✅ "Add a GET endpoint `/items/{id}` that returns a single item"
- ✅ "Fix the notification scheduling bug in `notifications.native.ts`"
- ✅ "Refactor the inventory context to use React Query"
- ✅ "Add error handling to the AddItemForm component"
- ✅ "Explain how the expiration date inference works"

## Remember

Cursor is a tool to **accelerate** your coding, not replace your thinking. Always:
- Understand what the code does
- Test thoroughly
- Review changes before committing
- Ask follow-up questions if something is unclear

Happy coding! 🎉
