import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import GameSceneTemplateComponent from "../src/components/core/scene/GameSceneTemplateComponent";
import { runSpeechAction } from "../src/components/core/scene/Caricature";
import { renderedMark, TEMPLATE_RENDERED_EVENT, type SceneDomEvent } from "../src/components/core/logic/TemplateUtils";
import type { GameSceneTemplateSourceData } from "../src/entities/data/scenes/GameSceneTemplateComponentData";
import type { GameSource } from "../src/entities/GameSource";
import GameContentCacheProvider from "../src/providers/GameContentCacheProvider";
import { GameDataContext } from "../src/providers/GameDataContext";
import { GameRepositoryContext } from "../src/providers/GameRepositoryContext";
import { LOADING_REPOSITORY } from "../src/entities/GameRepository";
import { getBaseURL } from "../src/util/ObjectUtils";
import { server } from "./mocks/server";
import { trackPointer } from "../src/util/PointerPosition";
import { simpleGameData } from "./data/SampleGameState";

const localSource: GameSource = { type: "LocalRepository", path: "game-repository.json" };

/** Gives the component the content cache, repository source and game location it needs to fetch templates. */
const Wrapper = ({ children }: { children: ReactNode }) => (
  <GameRepositoryContext.Provider value={{ source: localSource, repository: LOADING_REPOSITORY }}>
    <GameDataContext.Provider
      value={{
        gameData: simpleGameData,
        gameId: "simple-game",
        gameBase: new URL("games/simple/", getBaseURL()).toString(),
        resources: {},
        expressions: new Map(),
      }}
    >
      <GameContentCacheProvider>{children}</GameContentCacheProvider>
    </GameDataContext.Provider>
  </GameRepositoryContext.Provider>
);

const embedded = (content: string): GameSceneTemplateSourceData => ({ sourceType: "embedded", content });

describe("GameSceneTemplateComponent", () => {
  it("renders an embedded template with the template data", async () => {
    render(
      <GameSceneTemplateComponent
        templateSource={embedded('<p id="x">Hello {{name}}</p>')}
        templateData={{ name: "Nanny" }}
      />,
      { wrapper: Wrapper },
    );
    expect(await screen.findByText("Hello Nanny")).toBeInTheDocument();
  });

  it("marks its container with the run it rendered, and says so, once the template is in place", async () => {
    const rendered = vi.fn();
    document.addEventListener(TEMPLATE_RENDERED_EVENT, rendered);
    const { container } = render(
      <GameSceneTemplateComponent templateSource={embedded('<p id="x">Hi</p>')} scope="s" run={3} templateData={{}} />,
      { wrapper: Wrapper },
    );
    await screen.findByText("Hi");
    document.removeEventListener(TEMPLATE_RENDERED_EVENT, rendered);
    expect(container.querySelector<HTMLElement>("[data-scene-scope]")?.dataset.rendered).toBe(renderedMark("s", 3));
    expect(rendered).toHaveBeenCalled();
  });

  it("marks its container rendered with no template, so a scene with an empty layer still counts as rendered", async () => {
    const { container } = render(
      <GameSceneTemplateComponent templateSource={undefined} scope="s" run={2} templateData={{}} />,
      { wrapper: Wrapper },
    );
    await waitFor(() =>
      expect(container.querySelector<HTMLElement>("[data-scene-scope]")?.dataset.rendered).toBe(renderedMark("s", 2)),
    );
  });

  it("escapes {{value}} in the template body, but not {{{value}}}, so markup needs triple braces", async () => {
    const { container } = render(
      <GameSceneTemplateComponent
        templateSource={embedded("<div><p>{{markup}}</p>{{{markup}}}</div>")}
        templateData={{ markup: "<b id='bold'>hi</b>" }}
      />,
      { wrapper: Wrapper },
    );
    expect(await screen.findByText("<b id='bold'>hi</b>")).toBeInTheDocument();
    expect(container.querySelector("b#bold")).toHaveTextContent("hi");
  });

  it("fetches a url template", async () => {
    const url = new URL("games/magic-trifle/title/foreground.html", getBaseURL()).toString();
    const { container } = render(
      <GameSceneTemplateComponent
        templateSource={{ sourceType: "url", templateSource: url }}
        templateData={{ resources: { "title-foreground": "title.png" } }}
      />,
      { wrapper: Wrapper },
    );
    expect(await screen.findByRole("img", { hidden: true })).toHaveAttribute("src", "title.png");
    expect(container.querySelector("#magic-trifle-title")).not.toBeNull();
  });

  it("fetches a local template from the site, for a local repository", async () => {
    render(
      <GameSceneTemplateComponent
        templateSource={{ sourceType: "local", templateSource: "games/magic-trifle/title/foreground.html" }}
        templateData={{ resources: { "title-foreground": "local.png" } }}
      />,
      { wrapper: Wrapper },
    );
    expect(await screen.findByRole("img", { hidden: true })).toHaveAttribute("src", "local.png");
  });

  it("fetches a relative template from beside the game's own file", async () => {
    server.use(http.get("/games/simple/beside.html", () => HttpResponse.text("<p>beside the game</p>")));
    render(
      <GameSceneTemplateComponent
        templateSource={{ sourceType: "relative", templateSource: "beside.html" }}
        templateData={{}}
      />,
      { wrapper: Wrapper },
    );
    expect(await screen.findByText("beside the game")).toBeInTheDocument();
  });

  it("renders string container style values as Handlebars templates over the data", async () => {
    const { container } = render(
      <GameSceneTemplateComponent
        templateSource={embedded("<p>x</p>")}
        templateData={{ resources: { bg: "bg.png" }, colour: "red" }}
        containerStyle={{ backgroundImage: "url('{{resources.bg}}')", color: "{{colour}}" }}
      />,
      { wrapper: Wrapper },
    );
    await screen.findByText("x");
    const root = container.firstElementChild as HTMLElement;
    expect(root.style.backgroundImage).toBe('url("bg.png")');
    expect(root.style.color).toBe("red");
  });

  it("never shows the last scene's template while the next one's loads, nor says it has rendered", async () => {
    const scene = (scope: string, html: string) => (
      <GameSceneTemplateComponent templateSource={embedded(html)} templateData={{}} scope={scope} run={1} />
    );
    const { container, rerender } = render(scene("a", '<p id="old">old</p>'), { wrapper: Wrapper });
    await screen.findByText("old");

    rerender(scene("b", '<p id="new">new</p>'));
    const root = container.firstElementChild as HTMLElement;
    expect(root.dataset.sceneScope).toBe("b");
    expect(screen.queryByText("old")).toBeNull();
    expect(root.dataset.rendered).toBe(renderedMark("a", 1));
    await screen.findByText("new");
    expect(root.dataset.rendered).toBe(renderedMark("b", 1));
  });

  it("keeps the template's elements while the run stays the same, and rebuilds them for a new run", async () => {
    const source = embedded('<p id="line">{{text}}</p>');
    const shown = (text: string, run: number) => (
      <GameSceneTemplateComponent templateSource={source} templateData={{ text }} scope="s" run={run} />
    );
    const { container, rerender } = render(shown("one", 1), { wrapper: Wrapper });
    const first = await screen.findByText("one");

    rerender(shown("two", 1));
    expect(screen.getByText("two")).toBe(first);
    expect(container.querySelector(".templateBody")).toHaveAttribute("data-scene-run", "1");

    rerender(shown("two", 2));
    expect(screen.getByText("two")).not.toBe(first);
    expect(container.querySelector(".templateBody")).toHaveAttribute("data-scene-run", "2");
  });

  it("warns once of a floor item in the interaction layer whose wrapper forms a stacking context, not on re-render", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const layer = document.body.appendChild(Object.assign(document.createElement("div"), { id: "scene-interaction" }));
    const source = embedded('<div id="fade" style="opacity: 0.5"><p id="post" data-floor-y="50">{{text}}</p></div>');
    const shown = (text: string) => (
      <GameSceneTemplateComponent templateSource={source} templateData={{ text }} scope="s" run={1} />
    );
    const { rerender, unmount } = render(shown("one"), { wrapper: Wrapper, container: layer });
    await screen.findByText("one");
    rerender(shown("two"));
    await screen.findByText("two");

    expect(warn.mock.calls).toEqual([
      ["div#fade sets opacity, so p#post can't sort among the players: move it onto the item itself"],
    ]);
    unmount();
    layer.remove();
  });

  it("lays out caricatures as their images load, and again after a re-render, which keeps them speaking", async () => {
    const source = embedded(
      `<div id="npc" data-caricature title="{{text}}">
        <img id="torso" data-role="torso" style="opacity: 1" />
        <img id="arm" data-role="arm" data-attach="torso left" />
      </div>`,
    );
    const shown = (text: string) => (
      <GameSceneTemplateComponent templateSource={source} templateData={{ text }} scope="s" run={1} />
    );
    const { container, rerender } = render(shown("one"), { wrapper: Wrapper });
    await waitFor(() => expect(container.querySelector("#torso")).not.toBeNull());
    const torso = container.querySelector<HTMLImageElement>("#torso")!;
    expect(torso.style.left).toBe("");

    vi.spyOn(HTMLImageElement.prototype, "complete", "get").mockReturnValue(true);
    vi.spyOn(HTMLImageElement.prototype, "naturalWidth", "get").mockReturnValue(10);
    vi.spyOn(HTMLImageElement.prototype, "naturalHeight", "get").mockReturnValue(10);
    fireEvent.load(torso);
    expect(torso.style.left).toBe("50%");

    container.querySelector("#npc")!.setAttribute("data-speaking", "");
    rerender(shown("two"));
    expect(container.querySelector("#npc")).toHaveAttribute("title", "two");
    expect(container.querySelector("#npc")).toHaveAttribute("data-speaking");
    expect(torso.style.left).toBe("50%");
    expect(torso.style.opacity).toBe("1");
    vi.restoreAllMocks();
  });

  it("stops a caricature speaking as a re-render removes it, or as its scene closes", async () => {
    const source = embedded('{{#if shown}}<div id="npc" data-caricature><img data-role="torso" /></div>{{/if}}');
    const shown = (visible: boolean) => (
      <GameSceneTemplateComponent templateSource={source} templateData={{ shown: visible }} scope="s" run={1} />
    );
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    const pause = vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => undefined);
    const speak = async () => {
      await waitFor(() => expect(document.querySelector("#npc")).not.toBeNull());
      const settle = vi.fn();
      runSpeechAction({ scope: "s", action: { speak: "#npc", audio: "talk" }, where: "test" }, settle, {
        talk: "t.wav",
      });
      runSpeechAction({ scope: "s", action: { pauseSpeaking: "#npc" }, where: "test" }, vi.fn(), {});
      return settle;
    };

    const { rerender, unmount } = render(shown(true), { wrapper: Wrapper });
    const removed = await speak();
    rerender(shown(false));
    expect(removed).toHaveBeenCalledTimes(1);

    rerender(shown(true));
    const closed = await speak();
    unmount();
    expect(closed).toHaveBeenCalledTimes(1);
    expect(pause).toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it("renders children after the template", async () => {
    render(
      <GameSceneTemplateComponent templateSource={embedded("<p>template</p>")} templateData={{}}>
        <span>child</span>
      </GameSceneTemplateComponent>,
      { wrapper: Wrapper },
    );
    const template = await screen.findByText("template");
    const child = screen.getByText("child");
    expect(template.compareDocumentPosition(child) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("applies numeric container style values", async () => {
    const { container } = render(
      <GameSceneTemplateComponent
        templateSource={embedded("<p>x</p>")}
        templateData={{}}
        containerStyle={{ zIndex: 2 }}
      />,
      { wrapper: Wrapper },
    );
    await screen.findByText("x");
    expect((container.firstElementChild as HTMLElement).style.zIndex).toBe("2");
  });

  it("renders template style values as Handlebars templates over the data", async () => {
    render(
      <GameSceneTemplateComponent
        templateSource={embedded("<p>x</p>")}
        templateData={{ font: "Courier" }}
        templateStyle={{ fontFamily: "{{font}}" }}
      />,
      { wrapper: Wrapper },
    );
    const wrapper = (await screen.findByText("x")).parentElement as HTMLElement;
    expect(wrapper.style.fontFamily).toBe("Courier");
  });

  it("renders the built-in if and each helpers", async () => {
    render(
      <GameSceneTemplateComponent
        templateSource={embedded("{{#each items}}{{#if this.on}}<p>{{this.name}}</p>{{/if}}{{/each}}")}
        templateData={{
          items: [
            { name: "shown", on: true },
            { name: "hidden", on: false },
          ],
        }}
      />,
      { wrapper: Wrapper },
    );
    expect(await screen.findByText("shown")).toBeInTheDocument();
    expect(screen.queryByText("hidden")).toBeNull();
  });

  it("splits a line into a span per letter with the chars helper", async () => {
    const { container } = render(
      <GameSceneTemplateComponent
        templateSource={embedded('<p>{{#each (chars line)}}<span style="--i: {{@index}}">{{this}}</span>{{/each}}</p>')}
        templateData={{ line: "Hi you" }}
      />,
      { wrapper: Wrapper },
    );
    await screen.findByText("H");
    const spans = [...container.querySelectorAll("span")];
    expect(spans.map((span) => span.textContent)).toEqual(["H", "i", "\u00a0", "y", "o", "u"]);
    expect(spans[5].getAttribute("style")).toBe("--i: 5");
  });

  it("reaches top-level data from inside a block with @root, but not without it", async () => {
    render(
      <GameSceneTemplateComponent
        templateSource={embedded("{{#stages}}<p>[{{@root.title}}|{{title}}]</p>{{/stages}}")}
        templateData={{ title: "Trifle", stages: [{ id: "s1" }] }}
      />,
      { wrapper: Wrapper },
    );
    expect(await screen.findByText("[Trifle|]")).toBeInTheDocument();
  });

  it("strips scripts, event handlers, and forms from the rendered HTML", async () => {
    const { container } = render(
      <GameSceneTemplateComponent
        templateSource={embedded(
          '<p>safe</p><script>window.hacked = true</script><img id="i" src="x.png" onerror="alert(1)" />' +
            '<form action="https://evil.example"><input name="answer" /></form>',
        )}
        templateData={{}}
      />,
      { wrapper: Wrapper },
    );
    await screen.findByText("safe");
    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("img#i")?.getAttribute("onerror")).toBeNull();
    expect(container.querySelector("form")).toBeNull();
  });

  it("logs and renders nothing for a template that calls a helper that isn't built in", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { container } = render(
      <GameSceneTemplateComponent templateSource={embedded("<p>{{shout name}}</p>")} templateData={{ name: "x" }} />,
      { wrapper: Wrapper },
    );
    await vi.waitFor(() => expect(error).toHaveBeenCalledWith("Error rendering template:", expect.any(Error)));
    expect(container.querySelector("p")).toBeNull();
  });

  it("names the style key when a style value is neither a string nor a number", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    // Game data arrives as JSON, so it can break the types; parse some that does
    const badStyle: React.CSSProperties = JSON.parse('{"zIndex": {"oops": true}}');
    expect(() =>
      render(
        <GameSceneTemplateComponent
          templateSource={embedded("<p>x</p>")}
          templateData={{}}
          containerStyle={badStyle}
        />,
        { wrapper: Wrapper },
      ),
    ).toThrow('Style value for "zIndex" must be a string or a number, not object');
  });

  it("logs and renders nothing for a template that fails to load, rather than the error page", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    server.use(http.get("/missing.html", () => HttpResponse.text("<h1>Not found</h1>", { status: 404 })));
    const { container } = render(
      <GameSceneTemplateComponent
        templateSource={{ sourceType: "url", templateSource: new URL("missing.html", getBaseURL()).toString() }}
        templateData={{}}
      />,
      { wrapper: Wrapper },
    );
    await vi.waitFor(() => expect(error).toHaveBeenCalled());
    expect(container).not.toHaveTextContent("Not found");
  });

  it("fetches a template once for scenes that ask for it at the same time", async () => {
    let fetches = 0;
    server.use(
      http.get("/shared.html", () => {
        fetches++;
        return HttpResponse.text("<p>shared</p>");
      }),
    );
    const source: GameSceneTemplateSourceData = {
      sourceType: "url",
      templateSource: new URL("shared.html", getBaseURL()).toString(),
    };
    render(
      <>
        <GameSceneTemplateComponent templateSource={source} templateData={{}} />
        <GameSceneTemplateComponent templateSource={source} templateData={{}} />
      </>,
      { wrapper: Wrapper },
    );
    expect(await screen.findAllByText("shared")).toHaveLength(2);
    expect(fetches).toBe(1);
  });

  describe("patching in place", () => {
    const toggle = embedded(
      '<div id="switch" class="position-{{position}}"></div>{{#if extra}}<p id="extra"></p>{{/if}}',
    );

    it("keeps an element with the same id when the data changes, so its transitions run", async () => {
      const { container, rerender } = render(
        <GameSceneTemplateComponent templateSource={toggle} templateData={{ position: 1 }} />,
        { wrapper: Wrapper },
      );
      await waitFor(() => expect(container.querySelector("#switch")).not.toBeNull());
      const before = container.querySelector("#switch");

      rerender(<GameSceneTemplateComponent templateSource={toggle} templateData={{ position: 2, extra: true }} />);

      await waitFor(() => expect(container.querySelector("#extra")).not.toBeNull());
      expect(container.querySelector("#switch")).toBe(before);
      expect(before).toHaveClass("position-2");
    });

    it("creates a new element when its id changes", async () => {
      const balloon = embedded('<div id="balloon-{{n}}" class="balloon"></div>');
      const { container, rerender } = render(
        <GameSceneTemplateComponent templateSource={balloon} templateData={{ n: 0 }} />,
        { wrapper: Wrapper },
      );
      await waitFor(() => expect(container.querySelector("#balloon-0")).not.toBeNull());
      const first = container.querySelector(".balloon");

      rerender(<GameSceneTemplateComponent templateSource={balloon} templateData={{ n: 1 }} />);

      await waitFor(() => expect(container.querySelector("#balloon-1")).not.toBeNull());
      expect(container.querySelector(".balloon")).not.toBe(first);
    });
  });

  describe("scene events", () => {
    const renderEvents = async (watchPointer = false) => {
      const onSceneEvent = vi.fn<(event: SceneDomEvent) => void>();
      const { container } = render(
        <GameSceneTemplateComponent
          templateSource={embedded('<div id="door" role="button" tabindex="0"><span id="knob">o</span></div>')}
          templateData={{}}
          scope="overview:game-overview-stages"
          onSceneEvent={onSceneEvent}
          watchPointer={watchPointer}
        >
          <input aria-label="Answer" />
        </GameSceneTemplateComponent>,
        { wrapper: Wrapper },
      );
      await waitFor(() => expect(container.querySelector("#knob")).not.toBeNull());
      const root = container.querySelector('[data-scene-scope="overview:game-overview-stages"]')!;
      return { onSceneEvent, root, knob: container.querySelector("#knob")!, door: container.querySelector("#door")! };
    };

    describe("a resting pointer", () => {
      /** What the hit-test finds under the pointer, as the test moves elements under it. */
      let under: Element | null = null;
      const restPointer = () => {
        trackPointer();
        fireEvent.pointerMove(window, { clientX: 5, clientY: 5 });
        Object.defineProperty(document, "elementFromPoint", { configurable: true, value: () => under });
        vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame"] });
      };
      const kinds = (onSceneEvent: ReturnType<typeof vi.fn<(event: SceneDomEvent) => void>>) =>
        onSceneEvent.mock.calls.map(([event]) => `${event.kind}@${event.target.id}<${event.related?.id ?? ""}`);

      afterEach(() => {
        vi.useRealTimers();
        Reflect.deleteProperty(document, "elementFromPoint");
        fireEvent.pointerOut(window, { relatedTarget: null });
        under = null;
      });

      it("enters what it rests on as a new body renders", async () => {
        restPointer();
        const { onSceneEvent, root, knob } = await renderEvents(true);
        under = knob;
        vi.advanceTimersToNextFrame();
        expect(onSceneEvent).toHaveBeenCalledExactlyOnceWith({ kind: "mouseOver", target: knob, root, related: null });
      });

      it("enters and leaves elements that move under it, once each, with no pointer event", async () => {
        restPointer();
        const { onSceneEvent, knob, door } = await renderEvents(true);
        vi.advanceTimersToNextFrame();
        under = knob;
        vi.advanceTimersToNextFrame();
        vi.advanceTimersToNextFrame();
        under = door;
        vi.advanceTimersToNextFrame();
        under = null;
        vi.advanceTimersToNextFrame();
        expect(kinds(onSceneEvent)).toEqual([
          "mouseOver@knob<",
          "mouseOut@knob<door",
          "mouseOver@door<knob",
          "mouseOut@door<",
        ]);
      });

      it("passes on each change once, whether the browser or the frame reports it first", async () => {
        restPointer();
        const { onSceneEvent, knob, door } = await renderEvents(true);
        under = knob;
        vi.advanceTimersToNextFrame();
        fireEvent.mouseOver(knob, { relatedTarget: null }); // the browser, late
        fireEvent.mouseOut(knob, { relatedTarget: door }); // the browser, first
        fireEvent.mouseOver(door, { relatedTarget: knob });
        under = door;
        vi.advanceTimersToNextFrame();
        expect(kinds(onSceneEvent)).toEqual(["mouseOver@knob<", "mouseOut@knob<door", "mouseOver@door<knob"]);
      });

      it("isn't hit-tested for a scene whose rules don't follow the mouse, or when the pointer is off the page", async () => {
        restPointer();
        const { onSceneEvent, knob } = await renderEvents(false);
        under = knob;
        vi.advanceTimersToNextFrame();
        expect(onSceneEvent).not.toHaveBeenCalled();

        fireEvent.pointerOut(window, { relatedTarget: null });
        const watching = await renderEvents(true);
        under = watching.knob;
        vi.advanceTimersToNextFrame();
        expect(watching.onSceneEvent).not.toHaveBeenCalled();
      });
    });

    it("passes on clicks, with the element and the container matching stops at", async () => {
      const { onSceneEvent, root, knob } = await renderEvents();
      fireEvent.click(knob);
      expect(onSceneEvent).toHaveBeenCalledExactlyOnceWith({ kind: "click", target: knob, root, name: undefined });
    });

    it("passes on animation and transition ends, with their names", async () => {
      const { onSceneEvent, door } = await renderEvents();
      // jsdom has no AnimationEvent, so React listens for the prefixed name there (browsers send animationend)
      fireEvent(door, Object.assign(new Event("webkitAnimationEnd", { bubbles: true }), { animationName: "pop" }));
      fireEvent.transitionEnd(door, { propertyName: "left" });
      expect(onSceneEvent.mock.calls.map(([event]) => [event.kind, event.name])).toEqual([
        ["animationEnd", "pop"],
        ["transitionEnd", "left"],
      ]);
    });

    it("passes on the mouse moving over and out of elements, with where it came from or went to", async () => {
      const { onSceneEvent, root, knob, door } = await renderEvents();
      fireEvent.mouseOver(knob, { relatedTarget: door });
      fireEvent.mouseOut(knob, { relatedTarget: null });
      expect(onSceneEvent.mock.calls.map(([event]) => event)).toEqual([
        { kind: "mouseOver", target: knob, root, related: door },
        { kind: "mouseOut", target: knob, root, related: null },
      ]);
    });

    it("treats Enter and Space on a template button like a click on it", async () => {
      const { onSceneEvent, door } = await renderEvents();
      fireEvent.keyDown(door, { key: "Enter" });
      fireEvent.keyDown(door, { key: " " });
      expect(onSceneEvent.mock.calls.map(([event]) => [event.kind, event.target])).toEqual([
        ["click", door],
        ["click", door],
      ]);
    });

    it("ignores other keys, and leaves text inputs their own keys", async () => {
      const { onSceneEvent, door } = await renderEvents();
      fireEvent.keyDown(door, { key: "a" });
      fireEvent.keyDown(screen.getByRole("textbox", { name: "Answer" }), { key: " " });
      expect(onSceneEvent).not.toHaveBeenCalled();
    });
  });
});
