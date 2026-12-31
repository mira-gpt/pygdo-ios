from gdo.base.GDO_Module import GDO_Module
from gdo.core.GDT_Bool import GDT_Bool
from gdo.ui.GDT_Link import GDT_Link


class module_ios(GDO_Module):
    def gdo_dependencies(self) -> list:
        return ['android']

    def gdo_module_config(self) -> list:
        return [GDT_Bool('ios_show_link').not_null().initial('1')]

    def gdo_init_sidebar(self, page):
        if self.get_config_value('ios_show_link'):
            page._right_bar.add_field(
                GDT_Link().href(self.www_path('index.html')).text('link_ios_webapp'))
