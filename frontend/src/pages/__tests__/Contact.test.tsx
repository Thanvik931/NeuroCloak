// @vitest-environment happy-dom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import Contact from '../Contact';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

describe('Contact page', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    vi.restoreAllMocks();
  });

  afterEach(() => {
    document.body.removeChild(container);
  });

  const fillAndSubmit = async (formContainer: HTMLElement) => {
    const nameInput = formContainer.querySelector('input[type="text"]') as HTMLInputElement;
    const emailInput = formContainer.querySelector('input[type="email"]') as HTMLInputElement;
    const messageInput = formContainer.querySelector('textarea') as HTMLTextAreaElement;
    const form = formContainer.querySelector('form') as HTMLFormElement;

    const setValue = (el: HTMLInputElement | HTMLTextAreaElement, val: string) => {
      const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
      setter?.call(el, val);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };

    await act(async () => {
      setValue(nameInput, 'Auditor');
      setValue(emailInput, 'auditor@example.com');
      setValue(messageInput, 'Need trace clarification');
    });

    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
  };

  it('displays an error and stays on the form when /api/contact fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: 'Server unavailable' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' },
        })
      )
    );

    const root = createRoot(container);
    await act(async () => {
      root.render(React.createElement(MemoryRouter, null, React.createElement(Contact)));
    });

    await fillAndSubmit(container);

    expect(container.textContent).toContain('Server unavailable');
    expect(container.textContent).not.toContain('Message submitted');

    await act(async () => {
      root.unmount();
    });
  });

  it('shows logged confirmation only after /api/contact returns 2xx', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ status: 'ok', data: { status: 'LOGGED' } }), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        })
      )
    );

    const root = createRoot(container);
    await act(async () => {
      root.render(React.createElement(MemoryRouter, null, React.createElement(Contact)));
    });

    await fillAndSubmit(container);

    expect(container.textContent).toContain('Message submitted');
    expect(container.textContent).toContain('Your inquiry has been logged.');

    await act(async () => {
      root.unmount();
    });
  });
});
