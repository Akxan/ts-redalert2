import { createRoot, type Root } from 'react-dom/client';
import { Question, type QuestionProps } from './Question';
/** A question that is asked by a call and not by a page. There is one of them at a time. */
export class QuestionBox {
    private root?: Root;
    private props?: QuestionProps;
    private turn = 0;
    private leaving?: ReturnType<typeof setTimeout>;
    /** The number of the question that waits for its answer. Undefined if there is none. */
    get current(): number | undefined {
        return this.root && !this.leaving ? this.turn : undefined;
    }
    /** Another question takes the place of the one that is there. */
    show(props: QuestionProps): void {
        clearTimeout(this.leaving);
        this.leaving = undefined;
        this.turn++;
        this.draw(props);
    }
    /** The same question with other words. */
    change(change: Partial<QuestionProps>): void {
        if (this.props && !this.leaving) {
            this.draw({ ...this.props, ...change });
        }
    }
    /** Often another one follows at once. It is not taken away before that, so that the page behind it does not flash up. */
    close(): void {
        if (this.root) {
            this.leaving ??= setTimeout(this.leave);
        }
    }
    private readonly leave = (): void => {
        const { root } = this;
        this.root = this.props = this.leaving = undefined;
        root?.unmount();
    };
    private draw(props: QuestionProps): void {
        this.props = props;
        /** Nobody can answer twice. */
        const once = (action?: () => void) => action && (() => !this.leaving && action());
        // It hangs elsewhere, the element is only there because React wants one.
        this.root ??= createRoot(document.createElement('div'));
        this.root.render(<Question {...props} turn={this.turn} onClose={once(props.onClose)} buttons={props.buttons.map((button) => ({ ...button, onClick: once(button.onClick) }))}/>);
    }
}
