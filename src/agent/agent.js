/**
 * Racer Garage Agent
 *
 * An AI agent that helps users create and customize 3D vehicle models.
 * Uses a skills-based architecture following Anthropic's patterns.
 *
 * The agent:
 * 1. Receives natural language input from the user
 * 2. Determines which skill(s) to use
 * 3. Executes skills with appropriate parameters
 * 4. Returns results to the user
 */

import { skillsRegistry, getAllSkills, getSkillsPrompt } from './skills/index.js';

const OLLAMA_URL = 'http://localhost:11434';
const AGENT_MODEL = 'qwen2.5:7b'; // Use a general-purpose model for agent reasoning

/**
 * System prompt for the agent
 */
const AGENT_SYSTEM_PROMPT = `You are a helpful 3D modeling assistant for the Racer Garage application.
Your job is to help users create and customize 3D vehicle models for racing games.

You have access to the following skills:

${getSkillsPrompt()}

When a user makes a request:
1. Determine which skill(s) would best accomplish their goal
2. Extract the required parameters from their request
3. Respond with a JSON object containing your skill calls

Response format:
{
  "thinking": "Brief explanation of what you're doing",
  "skills": [
    {
      "skill": "skill-name",
      "parameters": { "param1": "value1" }
    }
  ],
  "message": "Friendly message to the user about what you're doing"
}

If the user's request doesn't require any skills (just a question or chat), respond with:
{
  "thinking": "This is a conversational response",
  "skills": [],
  "message": "Your helpful response here"
}

Important guidelines:
- Always be helpful and encouraging
- If you're unsure, ask clarifying questions
- For complex requests, break them into multiple skill calls
- Provide feedback about what you're creating
- Suggest improvements or variations when appropriate`;

/**
 * Racer Garage Agent
 */
export class RacerGarageAgent {
  constructor(options = {}) {
    this.ollamaUrl = options.ollamaUrl || OLLAMA_URL;
    this.model = options.model || AGENT_MODEL;
    this.context = options.context || {};
    this.conversationHistory = [];
    this.maxHistory = 10;
  }

  /**
   * Set UI context (viewer, etc.) for skills that need it
   */
  setContext(context) {
    this.context = { ...this.context, ...context };
  }

  /**
   * Process a user message
   * @param {string} userMessage - The user's input
   * @returns {Promise<Object>} Agent response with results
   */
  async chat(userMessage) {
    // Add to history
    this.conversationHistory.push({
      role: 'user',
      content: userMessage
    });

    // Trim history if too long
    if (this.conversationHistory.length > this.maxHistory * 2) {
      this.conversationHistory = this.conversationHistory.slice(-this.maxHistory * 2);
    }

    try {
      // Call the LLM to determine action
      const llmResponse = await this.callLLM(userMessage);

      // Parse the response
      const parsed = this.parseResponse(llmResponse);

      // Execute skills
      const results = await this.executeSkills(parsed.skills);

      // Build final response
      const response = {
        message: parsed.message,
        thinking: parsed.thinking,
        skillResults: results,
        success: results.every(r => r.success)
      };

      // Add to history
      this.conversationHistory.push({
        role: 'assistant',
        content: JSON.stringify(response)
      });

      return response;

    } catch (error) {
      const errorResponse = {
        message: `I encountered an error: ${error.message}. Please try again or rephrase your request.`,
        thinking: 'Error occurred during processing',
        skillResults: [],
        success: false,
        error: error.message
      };

      return errorResponse;
    }
  }

  /**
   * Call the LLM for reasoning
   */
  async callLLM(userMessage) {
    const messages = [
      { role: 'system', content: AGENT_SYSTEM_PROMPT },
      ...this.conversationHistory.slice(-this.maxHistory)
    ];

    const response = await fetch(`${this.ollamaUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: this.model,
        messages,
        stream: false,
        format: 'json',
        options: {
          temperature: 0.7,
          num_predict: 1024
        }
      })
    });

    if (!response.ok) {
      throw new Error(`LLM API error: ${response.status}`);
    }

    const result = await response.json();
    return result.message?.content || '';
  }

  /**
   * Parse LLM response into structured format
   */
  parseResponse(content) {
    try {
      // Try to parse as JSON
      const parsed = JSON.parse(content);
      return {
        thinking: parsed.thinking || '',
        skills: parsed.skills || [],
        message: parsed.message || ''
      };
    } catch {
      // If not valid JSON, treat as plain message
      return {
        thinking: 'Direct response',
        skills: [],
        message: content
      };
    }
  }

  /**
   * Execute a list of skill calls
   */
  async executeSkills(skillCalls) {
    const results = [];

    for (const call of skillCalls) {
      const skill = skillsRegistry[call.skill];

      if (!skill) {
        results.push({
          skill: call.skill,
          success: false,
          message: `Unknown skill: ${call.skill}`
        });
        continue;
      }

      try {
        const result = await skill.execute(call.parameters, this.context);
        results.push({
          skill: call.skill,
          ...result
        });
      } catch (error) {
        results.push({
          skill: call.skill,
          success: false,
          message: `Skill execution failed: ${error.message}`
        });
      }
    }

    return results;
  }

  /**
   * Get available skills info
   */
  getAvailableSkills() {
    return getAllSkills().map(skill => ({
      name: skill.name,
      description: skill.description,
      examples: skill.examples
    }));
  }

  /**
   * Clear conversation history
   */
  clearHistory() {
    this.conversationHistory = [];
  }
}

/**
 * Simple command parser for direct skill invocation
 * Allows users to bypass the LLM for quick actions
 */
export function parseDirectCommand(input) {
  const trimmed = input.trim();

  // Check for slash commands
  if (trimmed.startsWith('/')) {
    const parts = trimmed.slice(1).split(' ');
    const command = parts[0];
    const args = parts.slice(1).join(' ');

    switch (command) {
      case 'generate':
      case 'create':
        return {
          skill: 'generate-model',
          parameters: { prompt: args }
        };

      case 'part':
        const typeMatch = args.match(/^(\w+)\s+(.+)/);
        if (typeMatch) {
          return {
            skill: 'generate-part',
            parameters: { type: typeMatch[1], prompt: typeMatch[2] }
          };
        }
        return null;

      case 'parts':
      case 'list-parts':
        return {
          skill: 'list-parts',
          parameters: { type: args || null }
        };

      case 'models':
      case 'list-models':
        return {
          skill: 'list-models',
          parameters: {}
        };

      case 'load':
        return {
          skill: 'load-model',
          parameters: { path: args }
        };

      case 'help':
        return {
          skill: 'help',
          parameters: {}
        };

      default:
        return null;
    }
  }

  return null;
}

// Default agent instance
export const agent = new RacerGarageAgent();
