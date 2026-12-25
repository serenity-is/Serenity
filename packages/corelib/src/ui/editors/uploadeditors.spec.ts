import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Fluent } from "../../base";
import { UploadHelper, UploadInputOptions } from "../helpers/uploadhelper";
import {
    FileUploadEditor,
    ImageUploadEditor,
    MultipleFileUploadEditor,
    MultipleImageUploadEditor
} from "./uploadeditors";

describe("FileUploadEditor", () => {
    let capturedOptions: UploadInputOptions[];

    beforeEach(() => {
        capturedOptions = [];
        vi.spyOn(UploadHelper, "addUploadInput").mockImplementation((options) => {
            capturedOptions.push(options);
            return Fluent(document.createElement("input"));
        });
        vi.spyOn(UploadHelper, "checkImageConstraints").mockReturnValue(true);
    });

    afterEach(() => {
        vi.restoreAllMocks();
        document.body.innerHTML = "";
    });

    function create(options: any = {}): FileUploadEditor<any> {
        return new FileUploadEditor({
            element: el => document.body.appendChild(el),
            ...options
        } as any);
    }

    it("defaults allowNonImage and sets up the DOM", () => {
        const editor = create();
        expect(editor["options"]?.allowNonImage).toBe(true);
        expect(editor.domNode.classList.contains("s-FileUploadEditor")).toBe(true);
        expect(editor.domNode.classList.contains("hide-original-name")).toBe(true);
        expect(editor.domNode.querySelector(".add-file-button")).toBeTruthy();
        expect(editor.domNode.querySelector(".delete-button")).toBeTruthy();
        expect(editor.domNode.querySelector(".upload-progress")).toBeTruthy();
        expect(editor.domNode.querySelector("ul.file-items")).toBeTruthy();
        expect(editor.domNode.querySelector("input.s-offscreen")).toBeTruthy();
        expect(capturedOptions).toHaveLength(1);
        editor.destroy();
    });

    it("can override allowNonImage during construction", () => {
        const editor = create({ allowNonImage: false });
        expect(editor["options"]?.allowNonImage).toBe(false);
        editor.destroy();

        const editor2 = create({ allowNonImage: true });
        expect(editor2["options"]?.allowNonImage).toBe(true);
        editor2.destroy();
    });

    it("keeps the original-name hint when originalNameProperty is set", () => {
        const editor = create({ originalNameProperty: "OriginalName" });
        expect(editor.domNode.classList.contains("hide-original-name")).toBe(false);
        editor.destroy();
    });

    it("applies readonly during construction", () => {
        const editor = create({ readOnly: true });
        expect(editor.get_readOnly()).toBe(true);
        expect(editor.domNode.querySelector(".add-file-button")?.classList.contains("disabled")).toBe(true);
        editor.destroy();
    });

    it("sets a value from an object and populates the symbols", () => {
        const editor = create({ displayFileName: true });
        editor.set_value({ Filename: "temporary/abc.jpg", OriginalName: "abc.jpg" });
        expect(editor.domNode.querySelectorAll("li.file-item").length).toBe(1);
        expect((editor as any).hiddenInput.value).toBe("temporary/abc.jpg");
        expect(editor.get_value()).toEqual({ Filename: "temporary/abc.jpg", OriginalName: "abc.jpg" });
        editor.destroy();
    });

    it("sets a value from a string and extracts the original name", () => {
        const editor = create();
        editor.set_value("temporary/abc.jpg" as any);
        expect(editor.get_value()).toEqual({ Filename: "temporary/abc.jpg", OriginalName: "abc.jpg" });
        editor.set_value("temp\\dir\\file.png" as any);
        expect(editor.get_value().OriginalName).toBe("file.png");
        editor.set_value("" as any);
        expect(editor.get_value()).toBeNull();
        editor.destroy();
    });

    it("clears the value for blank or null filenames", () => {
        const editor = create();
        editor.set_value({ Filename: "  " } as any);
        expect(editor.get_value()).toBeNull();
        editor.set_value({ Filename: null } as any);
        expect(editor.get_value()).toBeNull();
        editor.set_value(null);
        expect(editor.get_value()).toBeNull();
        editor.destroy();
    });

    it("deletes the entity via the delete button", () => {
        const editor = create();
        editor.set_value({ Filename: "x.jpg", OriginalName: "x.jpg" });
        expect(editor.get_value()).not.toBeNull();
        (editor.domNode.querySelector(".delete-button") as HTMLElement).click();
        expect(editor.get_value()).toBeNull();
        expect((editor as any).hiddenInput.value).toBeFalsy();
        editor.destroy();
    });

    it("toggles readonly state and button availability", () => {
        const editor = create();
        expect(editor.get_readOnly()).toBe(false);
        editor.set_readOnly(true);
        expect(editor.get_readOnly()).toBe(true);
        expect(editor.domNode.querySelector(".add-file-button")?.classList.contains("disabled")).toBe(true);
        editor.set_readOnly(false);
        expect(editor.get_readOnly()).toBe(false);
        expect(editor.domNode.querySelector(".add-file-button")?.classList.contains("disabled")).toBe(false);
        editor.destroy();
    });

    it("shows the drop hint in place of the empty list, and hides the delete button without a file", () => {
        const editor = create();
        const hint = editor.domNode.querySelector<HTMLButtonElement>(".file-drop-hint");
        const list = editor.domNode.querySelector<HTMLElement>("ul.file-items");
        const del = editor.domNode.querySelector<HTMLElement>(".delete-button");
        expect(hint.hidden).toBe(false);
        expect(list.hidden).toBe(true);
        expect(hint.textContent).toBe("Controls.ImageUpload.DropFileHint");
        expect(del.hidden).toBe(true);

        editor.set_value({ Filename: "x.jpg", OriginalName: "x.jpg" });
        expect(hint.hidden).toBe(true);
        expect(list.hidden).toBe(false);
        expect(del.hidden).toBe(false);

        del.click();
        expect(hint.hidden).toBe(false);
        expect(del.hidden).toBe(true);
        editor.destroy();
    });

    it("hides the drop hint while read-only, and opens the file chooser when it is clicked", () => {
        const editor = create();
        const hint = editor.domNode.querySelector<HTMLButtonElement>(".file-drop-hint");
        const input = (editor as any).uploadInput.getNode() as HTMLInputElement;
        const click = vi.spyOn(input, "click").mockImplementation(() => { });
        hint.click();
        expect(click).toHaveBeenCalledTimes(1);

        editor.set_readOnly(true);
        expect(hint.hidden).toBe(true);
        expect(editor.domNode.querySelector<HTMLElement>("ul.file-items").hidden).toBe(false);
        editor.set_readOnly(false);
        expect(hint.hidden).toBe(false);
        editor.destroy();
    });

    it("hides the toolbar by default, with a menu on the corner of the file that replaces and removes it", () => {
        const editor = create();
        expect(editor.domNode.classList.contains("s-upload-compact")).toBe(true);
        expect(editor.domNode.querySelector<HTMLElement>(".s-Toolbar").hidden).toBe(true);
        expect(editor.domNode.querySelector(".file-menu")).toBeNull();

        editor.set_value({ Filename: "x.jpg", OriginalName: "x.jpg" });
        const menu = editor.domNode.querySelector<HTMLElement>("ul.file-items > li .file-menu");
        expect(menu.hidden).toBe(false);
        expect(menu.querySelector(".file-menu-toggle").getAttribute("data-bs-toggle")).toBe("dropdown");
        const input = (editor as any).uploadInput.getNode() as HTMLInputElement;
        const click = vi.spyOn(input, "click").mockImplementation(() => { });
        menu.querySelector<HTMLElement>(".file-replace").click();
        expect(click).toHaveBeenCalledTimes(1);

        editor.set_readOnly(true);
        expect(menu.hidden).toBe(true);
        editor.set_readOnly(false);
        expect(menu.hidden).toBe(false);
        menu.querySelector<HTMLElement>(".file-remove").click();
        expect(editor.get_value()).toBeNull();
        expect(editor.domNode.querySelector(".file-menu")).toBeNull();
        editor.destroy();
    });

    it("shows the toolbar with the option, the defaults, or buttons of its own", () => {
        const withOption = create({ toolbar: true });
        expect(withOption.domNode.querySelector<HTMLElement>(".s-Toolbar").hidden).toBe(false);
        withOption.set_value({ Filename: "x.jpg", OriginalName: "x.jpg" });
        expect(withOption.domNode.querySelector(".file-menu")).toBeNull();
        withOption.destroy();

        FileUploadEditor.defaults.toolbar = true;
        try {
            const withDefault = create();
            expect(withDefault.domNode.querySelector<HTMLElement>(".s-Toolbar").hidden).toBe(false);
            withDefault.destroy();
            const optionWins = create({ toolbar: false });
            expect(optionWins.domNode.querySelector<HTMLElement>(".s-Toolbar").hidden).toBe(true);
            optionWins.destroy();
        }
        finally {
            delete FileUploadEditor.defaults.toolbar;
        }

        class CustomButtons extends FileUploadEditor<any> {
            protected override getToolButtons() {
                return [...super.getToolButtons(), { title: "Scan", action: "scan", onClick: () => { } }];
            }
        }
        const custom = new CustomButtons({ element: (el: HTMLElement) => document.body.appendChild(el) } as any);
        expect(custom.domNode.querySelector<HTMLElement>(".s-Toolbar").hidden).toBe(false);
        expect(custom.domNode.classList.contains("s-upload-compact")).toBe(false);
        custom.destroy();
    });

    it("takes the text and the detail of the drop box from the options", () => {
        const editor = create({ dropHint: "Drop the contract", dropHintDetail: "PDF only" });
        expect(editor.domNode.querySelector(".file-drop-text").textContent).toBe("Drop the contract");
        expect(editor.domNode.querySelector(".file-drop-detail").textContent).toBe("PDF only");
        editor.destroy();
        const plain = create();
        expect(plain.domNode.querySelector(".file-drop-detail")).toBeNull();
        plain.destroy();
    });

    it("raises change when a file is uploaded or removed, but not when the value is set in code", () => {
        const editor = create();
        const changed = vi.fn();
        editor.domNode.parentElement.addEventListener("change", changed);
        editor.set_value({ Filename: "x.jpg", OriginalName: "x.jpg" });
        expect(changed).not.toHaveBeenCalled();

        capturedOptions[0].fileDone({ TemporaryFile: "temporary/y.jpg" } as any, "y.jpg", null);
        expect(changed).toHaveBeenCalledTimes(1);
        expect(editor.get_value().Filename).toBe("temporary/y.jpg");

        editor.domNode.querySelector<HTMLElement>(".file-remove").click();
        expect(changed).toHaveBeenCalledTimes(2);
        editor.destroy();
    });

    it("ignores a file that comes while it is read-only", () => {
        const editor = create();
        editor.set_readOnly(true);
        capturedOptions[0].fileDone({ TemporaryFile: "temporary/y.jpg" } as any, "y.jpg", null);
        expect(editor.get_value()).toBeNull();
        editor.destroy();
    });

    it("toggles the required class on the hidden input", () => {
        const editor = create();
        editor.set_required(true);
        expect(editor.get_required()).toBe(true);
        expect((editor as any).hiddenInput.classList.contains("required")).toBe(true);
        editor.set_required(false);
        expect(editor.get_required()).toBe(false);
        editor.destroy();
    });

    it("serializes the entity into edit values", () => {
        const editor = create();
        editor.set_value({ Filename: "f.txt" } as any);
        const target: any = {};
        editor.getEditValue({ name: "Field" } as any, target);
        expect(target.Field).toBe("f.txt");
        editor.setEditValue({ Field: "g.txt" }, { name: "Field" } as any);
        expect(editor.get_value().Filename).toBe("g.txt");
        editor.destroy();
    });

    it("derives the original name from the display filename", () => {
        const editor = create({ displayFileName: true });
        editor.setEditValue({ Field: "dir\\file.txt" }, { name: "Field" } as any);
        expect(editor.get_value().OriginalName).toBe("file.txt");
        editor.destroy();
    });

    it("reads the original name from a property when configured", () => {
        const editor = create({ originalNameProperty: "Orig" });
        editor.setEditValue({ Field: "f.txt", Orig: "Original.txt" }, { name: "Field" } as any);
        expect(editor.get_value().OriginalName).toBe("Original.txt");
        editor.destroy();
    });

    it("adds a file through the fileDone callback", () => {
        const editor = create();
        capturedOptions[0].fileDone!(
            { TemporaryFile: "t1.jpg", IsImage: true, Size: 10, Width: 10, Height: 10 } as any,
            "name.jpg",
            {});
        expect(editor.get_value()).toEqual({ Filename: "t1.jpg", OriginalName: "name.jpg" });
        expect(editor.domNode.querySelectorAll("li.file-item").length).toBe(1);
        editor.destroy();
    });

    it("skips the file when image constraints fail", () => {
        vi.mocked(UploadHelper.checkImageConstraints).mockReturnValue(false);
        const editor = create();
        capturedOptions[0].fileDone!({ TemporaryFile: "t1.jpg" } as any, "name.jpg", {});
        expect(editor.get_value()).toBeNull();
        expect(editor.domNode.querySelectorAll("li.file-item").length).toBe(0);
        editor.destroy();
    });

    it("returns the add-file button text", () => {
        const editor = create();
        expect(typeof editor["addFileButtonText"]()).toBe("string");
        editor.destroy();
    });

    it("uses the value property getter and setter", () => {
        const editor = create();
        editor.value = { Filename: "x.jpg", OriginalName: "x.jpg" } as any;
        expect(editor.value).toEqual({ Filename: "x.jpg", OriginalName: "x.jpg" });
        editor.destroy();
    });

    it("uses the whole filename as the original name without separators", () => {
        const editor = create({ displayFileName: true });
        editor.setEditValue({ Field: "file.txt" }, { name: "Field" } as any);
        expect(editor.get_value().OriginalName).toBe("file.txt");
        editor.destroy();
    });
});

describe("ImageUploadEditor", () => {
    beforeEach(() => {
        vi.spyOn(UploadHelper, "addUploadInput").mockImplementation(() => Fluent(document.createElement("input")));
    });

    afterEach(() => {
        vi.restoreAllMocks();
        document.body.innerHTML = "";
    });

    it("defaults allowNonImage to false and adds its class", () => {
        const editor = new ImageUploadEditor({ element: el => document.body.appendChild(el) } as any);
        expect(editor["options"]?.allowNonImage).toBe(false);
        expect(editor.domNode.classList.contains("s-ImageUploadEditor")).toBe(true);
        editor.destroy();
    });

    it("can override allowNonImage during construction", () => {
        const editor = new ImageUploadEditor({ element: el => document.body.appendChild(el), allowNonImage: false } as any);
        expect(editor["options"]?.allowNonImage).toBe(false);
        editor.destroy();

        const editor2 = new ImageUploadEditor({ element: el => document.body.appendChild(el), allowNonImage: true } as any);
        expect(editor2["options"]?.allowNonImage).toBe(true);
        editor2.destroy();
    });
});

describe("MultipleFileUploadEditor", () => {
    let capturedOptions: UploadInputOptions[];

    beforeEach(() => {
        capturedOptions = [];
        vi.spyOn(UploadHelper, "addUploadInput").mockImplementation((options) => {
            capturedOptions.push(options);
            return Fluent(document.createElement("input"));
        });
        vi.spyOn(UploadHelper, "checkImageConstraints").mockReturnValue(true);
    });

    afterEach(() => {
        vi.restoreAllMocks();
        document.body.innerHTML = "";
    });

    function create(options: any = {}): MultipleFileUploadEditor<any> {
        return new MultipleFileUploadEditor({
            element: el => document.body.appendChild(el),
            ...options
        } as any);
    }

    it("defaults allowNonImage", () => {
        const editor = create();
        expect(editor["options"]?.allowNonImage).toBe(true);
        editor.destroy();
    });

    it("can override allowNonImage during construction", () => {
        const editor = create({ allowNonImage: false });
        expect(editor["options"]?.allowNonImage).toBe(false);
        editor.destroy();

        const editor2 = create({ allowNonImage: true });
        expect(editor2["options"]?.allowNonImage).toBe(true);
        editor2.destroy();
    });

    it("sets up the DOM with only an add button", () => {
        const editor = create();
        expect(editor.domNode.classList.contains("s-MultipleFileUploadEditor")).toBe(true);
        expect(editor.domNode.querySelector(".add-file-button")).toBeTruthy();
        expect(editor.domNode.querySelector(".delete-button")).toBeFalsy();
        expect(editor.domNode.querySelector(".upload-progress")).toBeTruthy();
        expect(editor.domNode.querySelector("ul.file-items")).toBeTruthy();
        const hidden = (editor as any).hiddenInput as HTMLInputElement;
        expect(hidden.classList.contains("s-offscreen")).toBe(true);
        expect(hidden.hasAttribute("multiple")).toBe(true);
        // else the validator of the form doesn't know it
        expect(editor.domNode.contains(hidden)).toBe(true);
        editor.destroy();
    });

    it("shows the drop hint while there are no files", () => {
        const editor = create();
        const hint = editor.domNode.querySelector<HTMLButtonElement>(".file-drop-hint");
        expect(hint.hidden).toBe(false);
        expect(hint.textContent).toBe("Controls.ImageUpload.DropFilesHint");
        editor.set_value([{ Filename: "a.txt", OriginalName: "a.txt" }]);
        expect(hint.hidden).toBe(true);
        (editor.domNode.querySelector(".file-remove") as HTMLElement).click();
        expect(hint.hidden).toBe(false);
        editor.set_readOnly(true);
        expect(hint.hidden).toBe(true);
        editor.destroy();
    });

    it("adds a tile after the files that adds more, without the toolbar", () => {
        const editor = create();
        expect(editor.domNode.querySelector<HTMLElement>(".s-Toolbar").hidden).toBe(true);
        expect(editor.domNode.querySelector(".file-add-tile")).toBeNull();
        editor.set_value([{ Filename: "a.txt", OriginalName: "a.txt" }]);
        const tile = editor.domNode.querySelector<HTMLElement>("ul.file-items > li.file-add-tile");
        expect(tile).toBeTruthy();
        expect(tile.textContent).toBe("Controls.ImageUpload.AddMoreButton");
        const input = (editor as any).uploadInput.getNode() as HTMLInputElement;
        const click = vi.spyOn(input, "click").mockImplementation(() => { });
        tile.querySelector("button").click();
        expect(click).toHaveBeenCalledTimes(1);
        editor.set_readOnly(true);
        expect(tile.hidden).toBe(true);
        editor.destroy();

        const withToolbar = create({ toolbar: true });
        withToolbar.set_value([{ Filename: "a.txt", OriginalName: "a.txt" }]);
        expect(withToolbar.domNode.querySelector(".file-add-tile")).toBeNull();
        expect(withToolbar.domNode.querySelector<HTMLElement>(".s-Toolbar").hidden).toBe(false);
        withToolbar.destroy();
    });

    it("raises change when a file is uploaded or deleted", () => {
        const editor = create();
        const changed = vi.fn();
        editor.domNode.parentElement.addEventListener("change", changed);
        editor.set_value([{ Filename: "a.txt", OriginalName: "a.txt" }]);
        expect(changed).not.toHaveBeenCalled();
        capturedOptions[0].fileDone({ TemporaryFile: "temporary/b.txt" } as any, "b.txt", null);
        expect(changed).toHaveBeenCalledTimes(1);
        (editor.domNode.querySelector(".file-remove") as HTMLElement).click();
        expect(changed).toHaveBeenCalledTimes(2);
        expect(editor.get_value().map(x => x.Filename)).toEqual(["temporary/b.txt"]);
        editor.destroy();
    });

    it("adds multiple entities through fileDone", () => {
        const editor = create();
        capturedOptions[0].fileDone!({ TemporaryFile: "a.jpg", IsImage: true } as any, "a.jpg", {});
        capturedOptions[0].fileDone!({ TemporaryFile: "b.jpg", IsImage: true } as any, "b.jpg", {});
        expect(editor.get_value().length).toBe(2);
        expect(editor.domNode.querySelectorAll("li.file-item").length).toBe(2);
        expect((editor as any).hiddenInput.value).toBe("a.jpg");
        editor.destroy();
    });

    it("sets and clears the collection value", () => {
        const editor = create();
        editor.set_value([{ Filename: "x.jpg", OriginalName: "x.jpg" }]);
        expect(editor.get_value()).toEqual([{ Filename: "x.jpg", OriginalName: "x.jpg" }]);
        editor.set_value(null);
        expect(editor.get_value()).toEqual([]);
        editor.destroy();
    });

    it("has a menu on the corner of each file that replaces and removes it, without the toolbar", () => {
        const editor = create();
        editor.set_value([
            { Filename: "x.jpg", OriginalName: "x.jpg" },
            { Filename: "y.jpg", OriginalName: "y.jpg" }
        ]);
        expect(editor.domNode.querySelector("a.delete")).toBeNull();
        const menus = () => Array.from(editor.domNode.querySelectorAll<HTMLElement>("li.file-item > .file-menu"));
        expect(menus().map(x => x.hidden)).toEqual([false, false]);
        editor.set_readOnly(true);
        expect(menus().map(x => x.hidden)).toEqual([true, true]);
        editor.set_readOnly(false);
        expect(menus().map(x => x.hidden)).toEqual([false, false]);

        menus()[0].querySelector<HTMLElement>(".file-remove").click();
        expect(editor.get_value().map(x => x.Filename)).toEqual(["y.jpg"]);
        expect(menus().length).toBe(1);
        editor.destroy();
    });

    it("replaces a file in its place, with a file input of its own", () => {
        const editor = create();
        const changed = vi.fn();
        editor.domNode.parentElement.addEventListener("change", changed);
        editor.set_value([
            { Filename: "x.jpg", OriginalName: "x.jpg" },
            { Filename: "y.jpg", OriginalName: "y.jpg" },
            { Filename: "z.jpg", OriginalName: "z.jpg" }
        ]);
        const files = () => editor.get_value().map(x => x.Filename);
        const replace = (index: number) => editor.domNode.querySelectorAll<HTMLElement>(".file-replace")[index].click();
        const clicked = vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(() => { });

        replace(1);
        expect(clicked).toHaveBeenCalledTimes(1);
        expect(clicked.mock.contexts[0]).not.toBe((editor as any).uploadInput.getNode());
        expect(capturedOptions.length).toBe(2);
        expect(capturedOptions[1].allowMultiple).toBe(false);
        expect(capturedOptions[1].zone).toBeNull();
        expect(files()).toEqual(["x.jpg", "y.jpg", "z.jpg"]);

        // the chooser is cancelled, and a file is added
        capturedOptions[0].fileDone({ TemporaryFile: "temporary/a.jpg" } as any, "a.jpg", null);
        expect(files()).toEqual(["x.jpg", "y.jpg", "z.jpg", "temporary/a.jpg"]);
        expect(changed).toHaveBeenCalledTimes(1);

        replace(1);
        expect(capturedOptions.length).toBe(2);
        capturedOptions[1].fileDone({ TemporaryFile: "temporary/b.jpg" } as any, "b.jpg", null);
        expect(files()).toEqual(["x.jpg", "temporary/b.jpg", "z.jpg", "temporary/a.jpg"]);
        expect(editor.get_value()[1].OriginalName).toBe("b.jpg");
        expect(changed).toHaveBeenCalledTimes(2);
        editor.destroy();
    });

    it("keeps the file if the other one can't replace it", () => {
        const editor = create();
        editor.set_value([{ Filename: "x.jpg", OriginalName: "x.jpg" }]);
        const files = () => editor.get_value().map(x => x.Filename);
        vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(() => { });
        editor.domNode.querySelector<HTMLElement>(".file-replace").click();
        const done = () => capturedOptions[1].fileDone({ TemporaryFile: "temporary/b.jpg" } as any, "b.jpg", null);

        vi.mocked(UploadHelper.checkImageConstraints).mockReturnValue(false);
        done();
        expect(files()).toEqual(["x.jpg"]);

        vi.mocked(UploadHelper.checkImageConstraints).mockReturnValue(true);
        editor.set_readOnly(true);
        done();
        expect(files()).toEqual(["x.jpg"]);

        editor.set_readOnly(false);
        editor.domNode.querySelector<HTMLElement>(".file-remove").click();
        done();
        expect(files()).toEqual([]);
        editor.destroy();
    });

    it("removes an entity via its delete link, with the toolbar", () => {
        const editor = create({ toolbar: true });
        editor.set_value([
            { Filename: "x.jpg", OriginalName: "x.jpg" },
            { Filename: "y.jpg", OriginalName: "y.jpg" }
        ]);
        expect(editor.domNode.querySelector(".file-menu")).toBeNull();
        (editor.domNode.querySelectorAll("a.delete")[0] as HTMLElement).click();
        expect(editor.get_value().length).toBe(1);
        expect(editor.get_value()[0].Filename).toBe("y.jpg");
        editor.destroy();
    });

    it("toggles readonly and required state", () => {
        const editor = create();
        editor.set_value([{ Filename: "x.jpg" }]);
        expect(editor.get_readOnly()).toBe(false);
        editor.set_readOnly(true);
        expect(editor.get_readOnly()).toBe(true);
        expect(editor.domNode.querySelector(".add-file-button")?.classList.contains("disabled")).toBe(true);
        editor.set_readOnly(false);
        expect(editor.get_readOnly()).toBe(false);
        editor.set_required(true);
        expect(editor.get_required()).toBe(true);
        editor.destroy();
    });

    it("serializes edit values with optional json encoding", () => {
        const editor = create({ jsonEncodeValue: true });
        editor.set_value([{ Filename: "a.jpg" }]);
        const target: any = {};
        editor.getEditValue({ name: "Field" } as any, target);
        expect(JSON.parse(target.Field)).toEqual([{ Filename: "a.jpg" }]);
        editor.jsonEncodeValue = false;
        editor.getEditValue({ name: "Field2" } as any, target);
        expect(target.Field2).toEqual([{ Filename: "a.jpg" }]);
        expect(editor.jsonEncodeValue).toBe(false);
        editor.destroy();
    });

    it("parses json and plain string edit values", () => {
        const editor = create();
        editor.setEditValue({ Field: '[{"Filename":"a.jpg"}]' }, { name: "Field" } as any);
        expect(editor.get_value()).toEqual([{ Filename: "a.jpg" }]);
        editor.setEditValue({ Field: "plain.txt" }, { name: "Field" } as any);
        expect(editor.get_value()[0]).toEqual({ Filename: "plain.txt", OriginalName: "UnknownFile" });
        editor.setEditValue({ Field: null }, { name: "Field" } as any);
        expect(editor.get_value()).toEqual([]);
        editor.destroy();
    });

    it("skips the file when image constraints fail", () => {
        vi.mocked(UploadHelper.checkImageConstraints).mockReturnValue(false);
        const editor = create();
        capturedOptions[0].fileDone!({ TemporaryFile: "a.jpg" } as any, "a.jpg", {});
        expect(editor.get_value()).toEqual([]);
        expect(editor.domNode.querySelectorAll("li.file-item").length).toBe(0);
        editor.destroy();
    });

    it("uses the value property getter and setter", () => {
        const editor = create();
        editor.value = [{ Filename: "x.jpg", OriginalName: "x.jpg" }] as any;
        expect(editor.value).toEqual([{ Filename: "x.jpg", OriginalName: "x.jpg" }]);
        editor.destroy();
    });
});

describe("MultipleImageUploadEditor", () => {
    beforeEach(() => {
        vi.spyOn(UploadHelper, "addUploadInput").mockImplementation(() => Fluent(document.createElement("input")));
    });

    afterEach(() => {
        vi.restoreAllMocks();
        document.body.innerHTML = "";
    });

    it("defaults allowNonImage to false", () => {
        const editor = new MultipleImageUploadEditor({ element: el => document.body.appendChild(el) } as any);
        expect(editor["options"]?.allowNonImage).toBe(false);
        editor.destroy();
    });

    it("can override allowNonImage during construction", () => {
        const editor = new MultipleImageUploadEditor({ element: el => document.body.appendChild(el), allowNonImage: false } as any);
        expect(editor["options"]?.allowNonImage).toBe(false);
        editor.destroy();

        const editor2 = new MultipleImageUploadEditor({ element: el => document.body.appendChild(el), allowNonImage: true } as any);
        expect(editor2["options"]?.allowNonImage).toBe(true);
        editor2.destroy();
    });

    it("adds the multiple-image class", () => {
        const editor = new MultipleImageUploadEditor({ element: el => document.body.appendChild(el) } as any);
        expect(editor.domNode.classList.contains("s-MultipleImageUploadEditor")).toBe(true);
        editor.destroy();
    });
});

describe("the options of the upload editors", () => {
    it("are used when they are given in code", () => {
        for (const type of [FileUploadEditor, MultipleFileUploadEditor]) {
            const editor = new (type as any)({ readOnly: true, required: true }).init();
            expect(editor.get_readOnly()).toBe(true);
            expect(editor.get_required()).toBe(true);
            editor.destroy();
        }
    });

    it("shows no file for an empty text", () => {
        const editor = new MultipleFileUploadEditor({ jsonEncodeValue: true }).init();
        for (const value of ["", "  ", null, undefined]) {
            editor.setEditValue({ F: value }, { name: "F" });
            expect(editor.get_value()).toEqual([]);
        }
        editor.setEditValue({ F: "a.txt" }, { name: "F" });
        expect(editor.get_value()).toEqual([{ Filename: "a.txt", OriginalName: "UnknownFile" }]);
        editor.destroy();
    });
});
