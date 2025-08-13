'use server';

/**
 * @fileOverview This file defines a Genkit flow for suggesting code snippets based on the current editing context.
 *
 * - suggestCodeSnippets - A function that suggests code snippets.
 * - SuggestCodeSnippetsInput - The input type for the suggestCodeSnippets function.
 * - SuggestCodeSnippetsOutput - The return type for the suggestCodeSnippets function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const SuggestCodeSnippetsInputSchema = z.object({
  codeContext: z
    .string()
    .describe('The current code context in the editor.'),
  programmingLanguage: z
    .string()
    .describe('The programming language of the code.'),
});
export type SuggestCodeSnippetsInput = z.infer<typeof SuggestCodeSnippetsInputSchema>;

const SuggestCodeSnippetsOutputSchema = z.object({
  suggestions: z
    .array(z.string())
    .describe('An array of relevant code snippets.'),
});
export type SuggestCodeSnippetsOutput = z.infer<typeof SuggestCodeSnippetsOutputSchema>;

export async function suggestCodeSnippets(
  input: SuggestCodeSnippetsInput
): Promise<SuggestCodeSnippetsOutput> {
  return suggestCodeSnippetsFlow(input);
}

const prompt = ai.definePrompt({
  name: 'suggestCodeSnippetsPrompt',
  input: {schema: SuggestCodeSnippetsInputSchema},
  output: {schema: SuggestCodeSnippetsOutputSchema},
  prompt: `You are an AI code assistant that suggests relevant code snippets based on the current context.

      Given the following code context and programming language, provide an array of code snippet suggestions that would be helpful to the user.

      Programming Language: {{{programmingLanguage}}}
      Code Context: {{{codeContext}}}

      Ensure the suggestions are tailored to the given context and are syntactically correct.
      Return an array of code snippets. The array should be in JSON format.`,
});

const suggestCodeSnippetsFlow = ai.defineFlow(
  {
    name: 'suggestCodeSnippetsFlow',
    inputSchema: SuggestCodeSnippetsInputSchema,
    outputSchema: SuggestCodeSnippetsOutputSchema,
  },
  async input => {
    const {output} = await prompt(input);
    return output!;
  }
);
