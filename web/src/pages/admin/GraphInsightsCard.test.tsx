import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { GraphInsightsCard } from './AdminEvaluationPage';
import { graphInsights } from '../../lib/adminApi';

vi.mock('../../lib/supabase', () => import('../../test/supabaseMock'));
vi.mock('../../lib/adminApi', () => ({
  engineEvaluation: vi.fn(),
  graphInsights: vi.fn(async (a?: string, b?: string) => ({
    nodes: 261, connected_ingredients: 98, edges: 602, density: 0.127, components: 1, modularity: 0.25, data_source: 'database',
    hubs: [{ name: 'Onion', links: 60, strength: 52.1 }, { name: 'Tomato', links: 50, strength: 44 }],
    bridges: [{ name: 'Onion', betweenness: 0.21 }, { name: 'Lemon', betweenness: 0.12 }],
    communities: [{ size: 39, top: ['Tomato', 'Ginger'] }, { size: 6, top: ['Apple', 'Banana'] }],
    path: a && b ? [a, 'Onion', b] : undefined,
  })),
}));

describe('GraphInsightsCard', () => {
  it('shows NetworkX hubs, bridges, groups and a pairing path', async () => {
    render(<GraphInsightsCard />);
    expect(await screen.findByText('602')).toBeInTheDocument();
    expect(screen.getByText('Groups found')).toBeInTheDocument();
    expect(screen.getByText('Group 1 · 39 ingredients')).toBeInTheDocument();
    expect(screen.getByText('Apple, Banana')).toBeInTheDocument();
    expect(screen.getAllByText('Onion').length).toBeGreaterThanOrEqual(2);
    await userEvent.click(screen.getByRole('button', { name: 'Strongest pairing path' }));
    expect(await screen.findByText('Mutton → Onion → Lemon')).toBeInTheDocument();
    expect(graphInsights).toHaveBeenLastCalledWith('Mutton', 'Lemon');
  });
});
