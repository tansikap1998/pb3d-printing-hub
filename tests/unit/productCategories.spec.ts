import { test, expect } from "@playwright/test"
import { categoryOf, forSkadis } from "../../lib/productCategories"

test("products are put in a category by their name", () => {
  expect(categoryOf("PB3D ขาตั้ง IKEA SKÅDIS Pegboard แบบชิดกำแพง ไม่ใช้น็อต ฐานยาว 9 ซม.")).toBe("board")
  expect(categoryOf("IKEA SKÅDIS Pegboard ของแท้ แผ่นบอร์ดแขวนของ 36x56")).toBe("board")
  expect(categoryOf("PB3D แท่นวางจอย Xbox แบบตั้งโต๊ะ ขาตั้งจอยเกม")).toBe("gaming")
  expect(categoryOf("PB3D ตะขอรูปแมวติด IKEA SKÅDIS สำหรับแขวนกุญแจ หูฟัง")).toBe("desk")
  expect(categoryOf("PB3D ขาแขวนหูฟังติด IKEA SKÅDIS Pegboard รุ่นมาตรฐาน")).toBe("audio")
  expect(categoryOf("PB3D ที่วางแปรงมัทฉะ Chasen Holder")).toBe("kitchen")
  expect(categoryOf("ตลับใส่เหรียญ ดอกซากุระ หมุนได้")).toBe("gift")
  expect(categoryOf("PB3D กล่องใส่น็อตแขวน IKEA SKÅDIS")).toBe("tools")
  expect(categoryOf("PB3D กล่องใส่ปากกาติด IKEA SKÅDIS")).toBe("desk")
  expect(categoryOf("Something else")).toBe("other")
  expect(forSkadis("ที่แขวนสาย USB ติด IKEA SKÅDIS")).toBe(true)
  expect(forSkadis("ที่ใส่กล่องกาแฟแคปซูล Nespresso")).toBe(false)
})
