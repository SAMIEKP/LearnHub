import { rankResource } from "./rankResource";

test("class searches only match the selected Form", () => {
  const formTwo = { title: "Biology revision", subject: "Biology", form: "Form 2" };
  const formThree = { title: "Biology revision", subject: "Biology", form: "Form 3" };

  expect(rankResource(formThree, "Form 3")).toBeGreaterThan(0);
  expect(rankResource(formTwo, "Form 3")).toBe(0);
  expect(rankResource(formThree, "Biology Form 3")).toBeGreaterThan(0);
  expect(rankResource(formTwo, "Biology Form 3")).toBe(0);
});
