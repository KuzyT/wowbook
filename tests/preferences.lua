local now, starts, frames = 0, {}, {}
local mouseX, mouseY = 0, 0
local newFrame
local methods = {
    SetScript = function(self, name, callback) self[name] = callback end,
    SetShown = function(self, shown) self.shown = shown end,
    IsShown = function(self) return self.shown end,
    SetPoint = function(self, ...) self.point = {...} end,
    SetSize = function(self, width, height) self.size = {width, height} end,
    SetBackdropColor = function(self, ...) self.backdrop = {...} end,
    SetTextToFit = function(self, text) self.text = text end,
    SetTextColor = function(self, ...) self.color = {...} end,
    SetTextScale = function(self, scale) self.textScale = scale end,
    SetNormalTexture = function(self, path) self.normalTexture = path end,
    SetTexture = function(self, path) self.texture = path end,
    AddMaskTexture = function(self, mask) _G.minimapMask = {icon = self.texture, mask = mask.texture} end,
    SetAtlas = function(_, name) _G.lastAtlas = name end,
    GetEffectiveScale = function(self) return rawget(self, "scale") or 1 end,
    GetLeft = function(self) return self.left end,
    GetTop = function(self) return self.top end,
    GetWidth = function() return 140 end,
    GetHeight = function() return 140 end,
    GetCenter = function() return 725, 475 end,
    GetFrameLevel = function() return 1 end,
    GetNormalTexture = function() return newFrame() end,
    GetHighlightTexture = function() return newFrame() end,
    CreateFontString = function(_, name)
        local region = newFrame()
        if name then frames[name] = region end
        return region
    end,
    CreateTexture = function() return newFrame() end,
    CreateMaskTexture = function() return newFrame() end,
}
newFrame = function()
    return setmetatable({}, {__index = function(_, key) return methods[key] or function() end end})
end
CreateFrame = function(_, name)
    local frame = newFrame()
    frames[name or #frames + 1] = frame
    return frame
end
UIParent, Minimap = newFrame(), newFrame()
UIParent.left, UIParent.top = 0, 600
GetLocale = function() return "ruRU" end
GetTime = function() return now end
GetCursorPosition = function() return mouseX, mouseY end
C_AddOns = {GetAddOnInfo = function() end}
SlashCmdList = {}
PlaySoundFile = function() starts[#starts + 1] = now; return true, #starts end
StopSound = function() end

local id = string.rep("a", 32)
local second = string.rep("b", 32)
WoWBookHistory = {[id] = {position = 2, resume = true}}

local function login()
    frames = {}
    local ns = {}
    for _, file in ipairs({"Library", "Player", "Interface"}) do
        assert(loadfile("addon/WOWBook/" .. file .. ".lua"))("WOWBook", ns)
    end
    WOWBook_RegisterLibrary(1, {
        {id = id, title = "Test book", bounds = {0, 5.013333, 10}},
        {id = second, title = "Second book", bounds = {0, 5, 10}},
    })
    frames[1]:OnEvent("PLAYER_LOGIN")
    return frames[1], frames.WOWBookPanel, frames.WOWBookMinimapButton
end

local playback, panel, button = login()
assert(#starts == 0, "Old resume flag must not autoplay a book without opting in")
assert(frames.WOWBookBookTitle and frames.WOWBookBookTitle.color[1] > 0.8,
    "The dark theme gives the standalone title a light color")
assert(frames.WOWBookBookTitle.textScale == 1, "The dark title keeps its original size")
assert(frames.WOWBookBookPicker.normalTexture:find("\\Icons\\book", 1, true),
    "The panel picker uses a monochrome button icon")
assert(minimapMask and minimapMask.icon == "Interface\\AddOns\\WOWBook\\Icons\\WOWBook.tga" and
    minimapMask.mask:find("TempPortraitAlphaMask"), "The minimap logo uses the project icon and is clipped to a circle")
playback:OnEvent("PLAYER_LOGOUT")
assert(WoWBookHistory[id].position == 2, "Manual start must preserve the saved bookmark")

panel.left, panel.top, panel.scale = 153.75, 693.75, 0.8
panel:OnDragStop()
assert(WOWBookSettings.panelX == 123 and WOWBookSettings.panelY == -45)
mouseX, mouseY = 810, 475
button:OnDragStart()
button:OnDragStop()
assert(WOWBookSettings.minimapAngle == 0 and button.point[4] > 60)
button:OnClick()
assert(panel.shown == true, "Releasing a drag must not toggle the player")
button:OnMouseDown()
button:OnClick()
assert(panel.shown == false, "A normal click still toggles the player")

WOWBookSettings.autoplay = true
WOWBookSettings.theme = "map"
playback, panel, button = login()
assert(#starts == 1 and panel.shown == false)
assert(panel.point[1] == "TOPLEFT" and panel.point[4] == 123 and panel.point[5] == -45)
assert(button.point[1] == "CENTER" and button.point[4] > 60)
assert(panel.backdrop[1] > 0.7, "Saved map theme restores the parchment background")
now = 5.010
playback:OnUpdate(0.017)
assert(#starts == 1)
now = 5.027
playback:OnUpdate(0.017)
assert(#starts == 2, "The next frame hands off audio even with a hidden player")

WOWBookSettings.panelHeight = 110
WOWBookSettings.panelY = 110 - UIParent:GetHeight()
UnitFactionGroup = function() return "Horde" end
C_Texture = {GetAtlasInfo = function(name)
    if name == "TalkingHeads-Horde-TextBackground" then return {} end
end}
_, panel = login()
local title = frames.WOWBookBookTitle
assert(title and title.text == "Test book" and title.color[1] < 0.5,
    "The standalone title uses dark ink in the parchment theme")
assert(title.textScale < 1, "Only the parchment title is reduced")
assert(panel.size[2] == 117 and panel.point[5] == 117 - UIParent:GetHeight(),
    "Restoring panel height must keep its bottom edge at the bottom")
assert(lastAtlas == "TalkingHeads-Horde-TextBackground" and panel.backdrop[4] == 0,
    "The map skin uses the native faction scroll without a solid rectangle behind it")
_, panel = login()
assert(panel.point[5] == 117 - UIParent:GetHeight(), "Restoring twice must not move the panel again")
local books = {}
MenuUtil = {CreateContextMenu = function(_, build)
    build(nil, {
        CreateTitle = function() end,
        CreateRadio = function(_, name, _, select) books[name] = select end,
    })
end}
frames.WOWBookBookPicker:OnClick()
assert(books["Test book"] and books["Second book"], "Clicking the separate book icon opens the book list")
books["Second book"]()
assert(WOWBookSettings.selected == second and frames.WOWBookBookTitle.text == "Second book")
print("PASS autoplay, positions, round minimap button, panel height, themed title, separate book picker and clip handoff")
